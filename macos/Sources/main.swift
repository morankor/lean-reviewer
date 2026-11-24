import Cocoa
import UniformTypeIdentifiers
import WebKit

// MARK: - Custom URL Scheme Handler (serves dist/ cleanly from bundle)

final class AppBundleSchemeHandler: NSObject, WKURLSchemeHandler {
    private let webRoot: URL

    init(webRoot: URL) {
        self.webRoot = webRoot
        super.init()
    }

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        guard let url = urlSchemeTask.request.url else {
            urlSchemeTask.didFailWithError(NSError(domain: "LeanReviewer", code: 400))
            return
        }

        var relPath = url.path
        if relPath.isEmpty || relPath == "/" {
            relPath = "/index.html"
        }
        if relPath.hasPrefix("/") {
            relPath.removeFirst()
        }

        let fileURL = webRoot.appendingPathComponent(relPath).standardizedFileURL
        guard fileURL.path.hasPrefix(webRoot.standardizedFileURL.path),
              FileManager.default.fileExists(atPath: fileURL.path),
              let data = try? Data(contentsOf: fileURL) else {
            let notFound = HTTPURLResponse(
                url: url,
                statusCode: 404,
                httpVersion: "HTTP/1.1",
                headerFields: ["Content-Type": "text/plain"]
            )!
            urlSchemeTask.didReceive(notFound)
            urlSchemeTask.didReceive(Data("Not Found".utf8))
            urlSchemeTask.didFinish()
            return
        }

        let mime = mimeType(for: fileURL.pathExtension.lowercased())
        let response = HTTPURLResponse(
            url: url,
            statusCode: 200,
            httpVersion: "HTTP/1.1",
            headerFields: [
                "Content-Type": mime,
                "Content-Length": "\(data.count)",
                "Cache-Control": "no-cache",
            ]
        )!
        urlSchemeTask.didReceive(response)
        urlSchemeTask.didReceive(data)
        urlSchemeTask.didFinish()
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {}

    private func mimeType(for ext: String) -> String {
        switch ext {
        case "html", "htm": return "text/html; charset=utf-8"
        case "js", "mjs": return "application/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json": return "application/json; charset=utf-8"
        case "svg": return "image/svg+xml"
        case "png": return "image/png"
        case "woff2": return "font/woff2"
        case "woff": return "font/woff"
        case "ttf": return "font/ttf"
        default: return "application/octet-stream"
        }
    }
}

// MARK: - Native Bridge (JS <-> Swift IPC)

final class NativeBridge: NSObject, WKScriptMessageHandler {
    weak var webView: WKWebView?
    weak var window: NSWindow?

    private var activeTasks: [String: URLSessionDataTask] = [:]
    private var activeProcesses: [String: Process] = [:]
    private let taskLock = NSLock()
    private let session: URLSession = {
        let cfg = URLSessionConfiguration.default
        cfg.timeoutIntervalForRequest = 180
        cfg.timeoutIntervalForResource = 300
        return URLSession(configuration: cfg)
    }()

    private lazy var appSupportDir: URL = {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first!
        let dir = base.appendingPathComponent("LeanReviewer", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }()

    private var settingsURL: URL {
        appSupportDir.appendingPathComponent("settings.json")
    }

    private var cacheDir: URL {
        let dir = appSupportDir.appendingPathComponent("cache", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    func userContentController(
        _ userContentController: WKUserContentController,
        didReceive message: WKScriptMessage
    ) {
        guard let body = message.body as? [String: Any],
              let id = body["id"] as? String,
              let action = body["action"] as? String else {
            return
        }
        let params = body["params"] as? [String: Any] ?? [:]

        switch action {
        case "loadSettings":
            handleLoadSettings(id: id)
        case "saveSettings":
            handleSaveSettings(id: id, params: params)
        case "loadCache":
            handleLoadCache(id: id, params: params)
        case "saveCache":
            handleSaveCache(id: id, params: params)
        case "openFile":
            handleOpenFile(id: id)
        case "openFolder":
            handleOpenFolder(id: id)
        case "readFile":
            handleReadFile(id: id, params: params)
        case "exportFile":
            handleExportFile(id: id, params: params)
        case "listOllamaModels":
            handleListOllamaModels(id: id, params: params)
        case "detectSubscriptionClis":
            handleDetectSubscriptionClis(id: id)
        case "llmComplete":
            handleLlmComplete(id: id, params: params)
        case "cancelLlm":
            handleCancelLlm(id: id, params: params)
        case "verifyLean":
            handleVerifyLean(id: id, params: params)
        case "openExternal":
            handleOpenExternal(id: id, params: params)
        default:
            resolveJS(id: id, ok: false, payload: ["error": "Unknown action: \(action)"])
        }
    }

    // MARK: JS Dispatch Helpers

    func resolveJS(id: String, ok: Bool, payload: Any?) {
        DispatchQueue.main.async { [weak self] in
            guard let webView = self?.webView else { return }
            let jsonPayload: String
            if let p = payload, !(p is NSNull), JSONSerialization.isValidJSONObject(p),
               let data = try? JSONSerialization.data(withJSONObject: p),
               let str = String(data: data, encoding: .utf8) {
                jsonPayload = str
            } else if let str = payload as? String,
                      let data = try? JSONSerialization.data(withJSONObject: [str]),
                      let wrapped = String(data: data, encoding: .utf8) {
                jsonPayload = String(wrapped.dropFirst().dropLast())
            } else {
                jsonPayload = "null"
            }

            let idData = try? JSONSerialization.data(withJSONObject: [id])
            let idJson = idData.flatMap { String(data: $0, encoding: .utf8) }
                .map { String($0.dropFirst().dropLast()) } ?? "\"\""

            let js = "window.__nativeBridgeResolve && window.__nativeBridgeResolve(\(idJson), \(ok ? "true" : "false"), \(jsonPayload));"
            webView.evaluateJavaScript(js, completionHandler: nil)
        }
    }

    func emitEvent(name: String, payload: Any? = nil) {
        DispatchQueue.main.async { [weak self] in
            guard let webView = self?.webView else { return }
            let payloadJson: String
            if let p = payload, JSONSerialization.isValidJSONObject(p),
               let data = try? JSONSerialization.data(withJSONObject: p),
               let str = String(data: data, encoding: .utf8) {
                payloadJson = str
            } else if let s = payload as? String,
                      let data = try? JSONSerialization.data(withJSONObject: [s]),
                      let str = String(data: data, encoding: .utf8) {
                payloadJson = String(str.dropFirst().dropLast())
            } else {
                payloadJson = "null"
            }

            let nameData = try? JSONSerialization.data(withJSONObject: [name])
            let nameJson = nameData.flatMap { String(data: $0, encoding: .utf8) }
                .map { String($0.dropFirst().dropLast()) } ?? "\"\""

            let js = "window.__nativeEventDispatch && window.__nativeEventDispatch(\(nameJson), \(payloadJson));"
            webView.evaluateJavaScript(js, completionHandler: nil)
        }
    }

    // MARK: Settings & Cache

    private func handleLoadSettings(id: String) {
        guard let data = try? Data(contentsOf: settingsURL),
              let obj = try? JSONSerialization.jsonObject(with: data) else {
            resolveJS(id: id, ok: true, payload: NSNull())
            return
        }
        resolveJS(id: id, ok: true, payload: obj)
    }

    private func handleSaveSettings(id: String, params: [String: Any]) {
        guard let settings = params["settings"],
              JSONSerialization.isValidJSONObject(settings),
              let data = try? JSONSerialization.data(withJSONObject: settings, options: [.prettyPrinted]) else {
            resolveJS(id: id, ok: false, payload: ["error": "Invalid settings payload"])
            return
        }
        do {
            try data.write(to: settingsURL, options: .atomic)
            try FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: settingsURL.path)
            resolveJS(id: id, ok: true, payload: ["saved": true])
        } catch {
            resolveJS(id: id, ok: false, payload: ["error": error.localizedDescription])
        }
    }

    private func sanitizedCacheKey(_ key: String) -> String {
        let allowed = CharacterSet.alphanumerics.union(CharacterSet(charactersIn: "-_"))
        return String(key.unicodeScalars.filter { allowed.contains($0) }.prefix(64))
    }

    private func handleLoadCache(id: String, params: [String: Any]) {
        guard let key = params["key"] as? String else {
            resolveJS(id: id, ok: true, payload: NSNull())
            return
        }
        let file = cacheDir.appendingPathComponent("\(sanitizedCacheKey(key)).json")
        guard let data = try? Data(contentsOf: file),
              let obj = try? JSONSerialization.jsonObject(with: data) else {
            resolveJS(id: id, ok: true, payload: NSNull())
            return
        }
        resolveJS(id: id, ok: true, payload: obj)
    }

    private func handleSaveCache(id: String, params: [String: Any]) {
        guard let key = params["key"] as? String,
              let doc = params["doc"],
              JSONSerialization.isValidJSONObject(doc),
              let data = try? JSONSerialization.data(withJSONObject: doc) else {
            resolveJS(id: id, ok: false, payload: ["error": "Invalid cache payload"])
            return
        }
        let file = cacheDir.appendingPathComponent("\(sanitizedCacheKey(key)).json")
        do {
            try data.write(to: file, options: .atomic)
            resolveJS(id: id, ok: true, payload: ["saved": true])
        } catch {
            resolveJS(id: id, ok: false, payload: ["error": error.localizedDescription])
        }
    }

    // MARK: File & Folder Dialogs

    func readFileDict(at url: URL) throws -> [String: Any] {
        let content = try String(contentsOf: url, encoding: .utf8)
        let attrs = try? FileManager.default.attributesOfItem(atPath: url.path)
        let mtime = (attrs?[.modificationDate] as? Date)?.timeIntervalSince1970 ?? 0
        return [
            "path": url.path,
            "name": url.lastPathComponent,
            "content": content,
            "modifiedAt": Int(mtime * 1000),
        ]
    }

    private func handleOpenFile(id: String) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            let panel = NSOpenPanel()
            panel.canChooseFiles = true
            panel.canChooseDirectories = false
            panel.allowsMultipleSelection = false
            panel.title = "Open Lean 4 File"
            var types: [UTType] = [.plainText, .sourceCode]
            if let leanType = UTType(filenameExtension: "lean") {
                types.insert(leanType, at: 0)
            }
            panel.allowedContentTypes = types
            panel.allowsOtherFileTypes = true

            let response = panel.runModal()
            guard response == .OK, let url = panel.url else {
                self.resolveJS(id: id, ok: true, payload: NSNull())
                return
            }
            do {
                let dict = try self.readFileDict(at: url)
                self.resolveJS(id: id, ok: true, payload: dict)
            } catch {
                self.resolveJS(id: id, ok: false, payload: ["error": error.localizedDescription])
            }
        }
    }

    private func handleOpenFolder(id: String) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            let panel = NSOpenPanel()
            panel.canChooseFiles = false
            panel.canChooseDirectories = true
            panel.allowsMultipleSelection = false
            panel.title = "Open Lean 4 Project Folder"

            let response = panel.runModal()
            guard response == .OK, let rootURL = panel.url else {
                self.resolveJS(id: id, ok: true, payload: NSNull())
                return
            }

            DispatchQueue.global(qos: .userInitiated).async {
                var firstFileURL: URL? = nil
                let tree = self.scanLeanTree(dir: rootURL, depth: 0, firstFile: &firstFileURL)
                var result: [String: Any] = [
                    "rootPath": rootURL.path,
                    "rootName": rootURL.lastPathComponent,
                    "tree": tree,
                ]
                if let fURL = firstFileURL, let dict = try? self.readFileDict(at: fURL) {
                    result["firstFile"] = dict
                }
                self.resolveJS(id: id, ok: true, payload: result)
            }
        }
    }

    private let ignoredDirs: Set<String> = [
        ".git", ".lake", "build", ".build", "node_modules", ".vscode", ".github", "__pycache__"
    ]

    private func scanLeanTree(dir: URL, depth: Int, firstFile: inout URL?) -> [[String: Any]] {
        guard depth < 8 else { return [] }
        let fm = FileManager.default
        guard let items = try? fm.contentsOfDirectory(
            at: dir,
            includingPropertiesForKeys: [.isDirectoryKey],
            options: [.skipsHiddenFiles]
        ) else {
            return []
        }

        let sorted = items.sorted { $0.lastPathComponent.localizedStandardCompare($1.lastPathComponent) == .orderedAscending }
        var folders: [[String: Any]] = []
        var files: [[String: Any]] = []

        for item in sorted {
            let name = item.lastPathComponent
            let isDir = (try? item.resourceValues(forKeys: [.isDirectoryKey]).isDirectory) ?? false
            if isDir {
                if ignoredDirs.contains(name) { continue }
                let children = scanLeanTree(dir: item, depth: depth + 1, firstFile: &firstFile)
                if !children.isEmpty {
                    folders.append([
                        "name": name,
                        "path": item.path,
                        "isDirectory": true,
                        "children": children,
                    ])
                }
            } else if item.pathExtension.lowercased() == "lean" {
                if firstFile == nil { firstFile = item }
                files.append([
                    "name": name,
                    "path": item.path,
                    "isDirectory": false,
                ])
            }
        }
        return folders + files
    }

    private func handleReadFile(id: String, params: [String: Any]) {
        guard let path = params["path"] as? String else {
            resolveJS(id: id, ok: false, payload: ["error": "Missing path"])
            return
        }
        do {
            let dict = try readFileDict(at: URL(fileURLWithPath: path))
            resolveJS(id: id, ok: true, payload: dict)
        } catch {
            resolveJS(id: id, ok: false, payload: ["error": error.localizedDescription])
        }
    }

    private func handleExportFile(id: String, params: [String: Any]) {
        guard let defaultFileName = params["defaultFileName"] as? String,
              let content = params["content"] as? String else {
            resolveJS(id: id, ok: false, payload: ["error": "Missing export arguments"])
            return
        }
        let ext = (params["extension"] as? String) ?? "md"
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            let panel = NSSavePanel()
            panel.nameFieldStringValue = defaultFileName
            panel.title = ext == "tex" ? "Export LaTeX Document" : "Export Markdown Document"
            if let ut = UTType(filenameExtension: ext) {
                panel.allowedContentTypes = [ut]
            }
            let response = panel.runModal()
            guard response == .OK, let url = panel.url else {
                self.resolveJS(id: id, ok: true, payload: ["saved": false])
                return
            }
            do {
                try content.write(to: url, atomically: true, encoding: .utf8)
                self.resolveJS(id: id, ok: true, payload: ["saved": true, "path": url.path])
            } catch {
                self.resolveJS(id: id, ok: false, payload: ["error": error.localizedDescription])
            }
        }
    }

    // MARK: Ollama & Multi-Provider LLM HTTP Client

    private func handleListOllamaModels(id: String, params: [String: Any]) {
        let rawBase = (params["baseUrl"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines)
        let base = (rawBase?.isEmpty == false ? rawBase! : "http://localhost:11434")
            .trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        guard let url = URL(string: "\(base)/api/tags") else {
            resolveJS(id: id, ok: false, payload: ["error": "Invalid Ollama URL"])
            return
        }
        var req = URLRequest(url: url)
        req.timeoutInterval = 8
        session.dataTask(with: req) { [weak self] data, response, error in
            if let error = error {
                self?.resolveJS(id: id, ok: false, payload: ["error": error.localizedDescription])
                return
            }
            guard let data = data,
                  let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                  let models = obj["models"] as? [[String: Any]] else {
                self?.resolveJS(id: id, ok: true, payload: [])
                return
            }
            let names = models.compactMap { $0["name"] as? String }
            self?.resolveJS(id: id, ok: true, payload: names)
        }.resume()
    }

    private func handleCancelLlm(id: String, params: [String: Any]) {
        if let reqId = params["requestId"] as? String {
            taskLock.lock()
            let task = activeTasks.removeValue(forKey: reqId)
            let proc = activeProcesses.removeValue(forKey: reqId)
            taskLock.unlock()
            task?.cancel()
            if let proc = proc, proc.isRunning {
                proc.terminate()
            }
        }
        resolveJS(id: id, ok: true, payload: ["cancelled": true])
    }

    private func handleLlmComplete(id: String, params: [String: Any]) {
        guard let requestId = params["requestId"] as? String,
              let provider = params["provider"] as? String,
              let model = params["model"] as? String,
              let systemPrompt = params["systemPrompt"] as? String,
              let userPrompt = params["userPrompt"] as? String else {
            resolveJS(id: id, ok: false, payload: ["error": "Missing LLM request fields"])
            return
        }
        let apiKey = (params["apiKey"] as? String) ?? ""
        let baseUrl = (params["baseUrl"] as? String) ?? ""
        let jsonMode = (params["jsonMode"] as? Bool) ?? false

        if provider == "claude_cli" || provider == "codex_cli" || provider == "gemini_cli" {
            handleSubscriptionCliLlm(
                id: id,
                requestId: requestId,
                provider: provider,
                model: model,
                customBinaryPath: baseUrl,
                systemPrompt: systemPrompt,
                userPrompt: userPrompt
            )
            return
        }

        do {
            let request = try buildLlmRequest(
                provider: provider,
                apiKey: apiKey,
                model: model,
                baseUrl: baseUrl,
                systemPrompt: systemPrompt,
                userPrompt: userPrompt,
                jsonMode: jsonMode
            )

            let task = session.dataTask(with: request) { [weak self] data, response, error in
                guard let self = self else { return }
                self.taskLock.lock()
                self.activeTasks.removeValue(forKey: requestId)
                self.taskLock.unlock()

                if let error = error {
                    self.resolveJS(id: id, ok: false, payload: ["error": error.localizedDescription])
                    return
                }
                guard let http = response as? HTTPURLResponse, let data = data else {
                    self.resolveJS(id: id, ok: false, payload: ["error": "No HTTP response received"])
                    return
                }
                guard (200...299).contains(http.statusCode) else {
                    let bodyText = String(data: data, encoding: .utf8) ?? ""
                    let snippet = String(bodyText.prefix(500))
                    self.resolveJS(
                        id: id,
                        ok: false,
                        payload: ["error": "\(provider.uppercased()) API error (HTTP \(http.statusCode)): \(snippet)"]
                    )
                    return
                }

                do {
                    let text = try self.extractLlmText(provider: provider, data: data)
                    self.resolveJS(id: id, ok: true, payload: ["text": text])
                } catch {
                    self.resolveJS(id: id, ok: false, payload: ["error": error.localizedDescription])
                }
            }

            taskLock.lock()
            activeTasks[requestId] = task
            taskLock.unlock()
            task.resume()
        } catch {
            resolveJS(id: id, ok: false, payload: ["error": error.localizedDescription])
        }
    }

    private func buildLlmRequest(
        provider: String,
        apiKey: String,
        model: String,
        baseUrl: String,
        systemPrompt: String,
        userPrompt: String,
        jsonMode: Bool
    ) throws -> URLRequest {
        switch provider {
        case "gemini":
            let encModel = model.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? model
            let encKey = apiKey.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? apiKey
            guard let url = URL(string: "https://generativelanguage.googleapis.com/v1beta/models/\(encModel):generateContent?key=\(encKey)") else {
                throw NSError(domain: "LeanReviewer", code: 1, userInfo: [NSLocalizedDescriptionKey: "Invalid Gemini URL"])
            }
            var req = URLRequest(url: url)
            req.httpMethod = "POST"
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            var genCfg: [String: Any] = ["temperature": 0.2]
            if jsonMode { genCfg["responseMimeType"] = "application/json" }
            let body: [String: Any] = [
                "system_instruction": ["parts": [["text": systemPrompt]]],
                "contents": [["role": "user", "parts": [["text": userPrompt]]]],
                "generationConfig": genCfg,
            ]
            req.httpBody = try JSONSerialization.data(withJSONObject: body)
            return req

        case "openai":
            let root = (baseUrl.isEmpty ? "https://api.openai.com/v1" : baseUrl)
                .trimmingCharacters(in: CharacterSet(charactersIn: "/"))
            guard let url = URL(string: "\(root)/chat/completions") else {
                throw NSError(domain: "LeanReviewer", code: 1, userInfo: [NSLocalizedDescriptionKey: "Invalid OpenAI URL"])
            }
            var req = URLRequest(url: url)
            req.httpMethod = "POST"
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            if !apiKey.isEmpty {
                req.setValue("Bearer \(apiKey)", forHTTPHeaderField: "Authorization")
            }
            var body: [String: Any] = [
                "model": model,
                "temperature": 0.2,
                "messages": [
                    ["role": "system", "content": systemPrompt],
                    ["role": "user", "content": userPrompt],
                ],
            ]
            if jsonMode {
                body["response_format"] = ["type": "json_object"]
            }
            req.httpBody = try JSONSerialization.data(withJSONObject: body)
            return req

        case "anthropic":
            guard let url = URL(string: "https://api.anthropic.com/v1/messages") else {
                throw NSError(domain: "LeanReviewer", code: 1, userInfo: [NSLocalizedDescriptionKey: "Invalid Anthropic URL"])
            }
            var req = URLRequest(url: url)
            req.httpMethod = "POST"
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.setValue(apiKey, forHTTPHeaderField: "x-api-key")
            req.setValue("2023-06-01", forHTTPHeaderField: "anthropic-version")
            let body: [String: Any] = [
                "model": model,
                "max_tokens": 8192,
                "temperature": 0.2,
                "system": systemPrompt,
                "messages": [["role": "user", "content": userPrompt]],
            ]
            req.httpBody = try JSONSerialization.data(withJSONObject: body)
            return req

        case "ollama":
            let root = (baseUrl.isEmpty ? "http://localhost:11434" : baseUrl)
                .trimmingCharacters(in: CharacterSet(charactersIn: "/"))
            guard let url = URL(string: "\(root)/api/chat") else {
                throw NSError(domain: "LeanReviewer", code: 1, userInfo: [NSLocalizedDescriptionKey: "Invalid Ollama URL"])
            }
            var req = URLRequest(url: url)
            req.httpMethod = "POST"
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            var body: [String: Any] = [
                "model": model,
                "stream": false,
                "messages": [
                    ["role": "system", "content": systemPrompt],
                    ["role": "user", "content": userPrompt],
                ],
            ]
            if jsonMode {
                body["format"] = "json"
            }
            req.httpBody = try JSONSerialization.data(withJSONObject: body)
            return req

        default:
            throw NSError(domain: "LeanReviewer", code: 1, userInfo: [NSLocalizedDescriptionKey: "Unsupported provider: \(provider)"])
        }
    }

    private func extractLlmText(provider: String, data: Data) throws -> String {
        guard let obj = try JSONSerialization.jsonObject(with: data) as? [String: Any] else {
            throw NSError(domain: "LeanReviewer", code: 2, userInfo: [NSLocalizedDescriptionKey: "Invalid JSON returned by provider"])
        }
        switch provider {
        case "gemini":
            if let candidates = obj["candidates"] as? [[String: Any]],
               let content = candidates.first?["content"] as? [String: Any],
               let parts = content["parts"] as? [[String: Any]] {
                return parts.compactMap { $0["text"] as? String }.joined()
            }
            throw NSError(domain: "LeanReviewer", code: 2, userInfo: [NSLocalizedDescriptionKey: "Empty response from Gemini"])
        case "openai":
            if let choices = obj["choices"] as? [[String: Any]],
               let message = choices.first?["message"] as? [String: Any],
               let content = message["content"] as? String {
                return content
            }
            throw NSError(domain: "LeanReviewer", code: 2, userInfo: [NSLocalizedDescriptionKey: "Empty response from OpenAI"])
        case "anthropic":
            if let blocks = obj["content"] as? [[String: Any]] {
                let texts = blocks.compactMap { ($0["type"] as? String) == "text" ? ($0["text"] as? String) : nil }
                if !texts.isEmpty { return texts.joined() }
            }
            throw NSError(domain: "LeanReviewer", code: 2, userInfo: [NSLocalizedDescriptionKey: "Empty response from Anthropic"])
        case "ollama":
            if let message = obj["message"] as? [String: Any],
               let content = message["content"] as? String {
                return content
            }
            throw NSError(domain: "LeanReviewer", code: 2, userInfo: [NSLocalizedDescriptionKey: "Empty response from Ollama"])
        default:
            return ""
        }
    }

    // MARK: Subscription CLI Detection & Execution (claude / codex / gemini)

    private func buildRichShellEnv() -> [String: String] {
        let home = FileManager.default.homeDirectoryForCurrentUser.path
        var env = ProcessInfo.processInfo.environment
        var extraPaths = [
            "\(home)/.elan/bin",
            "\(home)/.local/bin",
            "\(home)/.npm-global/bin",
            "\(home)/.bun/bin",
            "\(home)/.volta/bin",
            "\(home)/.cargo/bin",
            "/opt/homebrew/bin",
            "/usr/local/bin",
            "/usr/bin",
            "/bin",
        ]
        // Include any nvm node bin directories
        let nvmDir = URL(fileURLWithPath: "\(home)/.nvm/versions/node")
        if let versions = try? FileManager.default.contentsOfDirectory(at: nvmDir, includingPropertiesForKeys: nil) {
            for v in versions.sorted(by: { $0.lastPathComponent > $1.lastPathComponent }) {
                extraPaths.insert(v.appendingPathComponent("bin").path, at: 0)
            }
        }
        let existing = env["PATH"] ?? ""
        env["PATH"] = (extraPaths + [existing]).filter { !$0.isEmpty }.joined(separator: ":")
        return env
    }

    private func findCliBinary(_ name: String, overridePath: String? = nil) -> String? {
        let fm = FileManager.default
        if let custom = overridePath?.trimmingCharacters(in: .whitespacesAndNewlines),
           !custom.isEmpty,
           fm.isExecutableFile(atPath: custom) {
            return custom
        }
        let env = buildRichShellEnv()
        for dir in (env["PATH"] ?? "").split(separator: ":") {
            let candidate = "\(dir)/\(name)"
            if fm.isExecutableFile(atPath: candidate) {
                return candidate
            }
        }
        return nil
    }

    private func quickCliVersion(binaryPath: String, env: [String: String]) -> String? {
        let proc = Process()
        proc.executableURL = URL(fileURLWithPath: binaryPath)
        proc.arguments = ["--version"]
        proc.environment = env
        let outPipe = Pipe()
        proc.standardOutput = outPipe
        proc.standardError = Pipe()
        guard (try? proc.run()) != nil else { return nil }
        let sem = DispatchSemaphore(value: 0)
        proc.terminationHandler = { _ in sem.signal() }
        if sem.wait(timeout: .now() + 4.0) == .timedOut {
            proc.terminate()
            return nil
        }
        let data = outPipe.fileHandleForReading.readDataToEndOfFile()
        let first = String(data: data, encoding: .utf8)?
            .components(separatedBy: .newlines)
            .first?
            .trimmingCharacters(in: .whitespacesAndNewlines)
        return (first?.isEmpty == false) ? first : nil
    }

    private func handleDetectSubscriptionClis(id: String) {
        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            guard let self = self else { return }
            let env = self.buildRichShellEnv()
            let specs: [(String, String)] = [
                ("claude_cli", "claude"),
                ("codex_cli", "codex"),
                ("gemini_cli", "gemini"),
            ]
            var results: [[String: Any]] = []
            for (pid, bin) in specs {
                if let path = self.findCliBinary(bin) {
                    var item: [String: Any] = [
                        "id": pid,
                        "binary": bin,
                        "installed": true,
                        "path": path,
                    ]
                    if let ver = self.quickCliVersion(binaryPath: path, env: env) {
                        item["version"] = ver
                    }
                    results.append(item)
                } else {
                    results.append([
                        "id": pid,
                        "binary": bin,
                        "installed": false,
                    ])
                }
            }
            self.resolveJS(id: id, ok: true, payload: results)
        }
    }

    private func handleSubscriptionCliLlm(
        id: String,
        requestId: String,
        provider: String,
        model: String,
        customBinaryPath: String,
        systemPrompt: String,
        userPrompt: String
    ) {
        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            guard let self = self else { return }
            let binaryName: String
            let installHint: String
            switch provider {
            case "claude_cli":
                binaryName = "claude"
                installHint = "Install Claude Code (`npm install -g @anthropic-ai/claude-code`) and run `claude` once in Terminal to sign in with your Claude subscription."
            case "codex_cli":
                binaryName = "codex"
                installHint = "Install OpenAI Codex CLI (`npm install -g @openai/codex`) and run `codex login` in Terminal to sign in with your ChatGPT subscription."
            case "gemini_cli":
                binaryName = "gemini"
                installHint = "Install Gemini CLI (`npm install -g @google/gemini-cli`) and run `gemini` once in Terminal to sign in with your Google account."
            default:
                self.resolveJS(id: id, ok: false, payload: ["error": "Unsupported CLI provider: \(provider)"])
                return
            }

            guard let binPath = self.findCliBinary(binaryName, overridePath: customBinaryPath) else {
                self.resolveJS(id: id, ok: false, payload: [
                    "error": "`\(binaryName)` CLI was not found on your Mac. \(installHint)"
                ])
                return
            }

            let env = self.buildRichShellEnv()
            let cleanModel = model.trimmingCharacters(in: .whitespacesAndNewlines)
            let useExplicitModel = !cleanModel.isEmpty && cleanModel.lowercased() != "default"

            let combinedPrompt = """
            SYSTEM INSTRUCTIONS:
            \(systemPrompt)

            USER REQUEST:
            \(userPrompt)
            """

            let proc = Process()
            proc.executableURL = URL(fileURLWithPath: binPath)
            proc.environment = env

            var tempOutputURL: URL? = nil
            var args: [String] = []

            switch provider {
            case "claude_cli":
                args = ["-p", "--output-format", "text"]
                if useExplicitModel {
                    args += ["--model", cleanModel]
                }
            case "codex_cli":
                let tmp = FileManager.default.temporaryDirectory
                    .appendingPathComponent("leanreviewer-codex-\(UUID().uuidString).txt")
                tempOutputURL = tmp
                args = ["exec", "-", "--skip-git-repo-check", "--sandbox", "read-only", "-o", tmp.path]
                if useExplicitModel {
                    args += ["-m", cleanModel]
                }
            case "gemini_cli":
                args = ["-p", "Follow the system instructions and answer the user request provided via stdin."]
                if useExplicitModel {
                    args += ["-m", cleanModel]
                }
            default:
                break
            }

            proc.arguments = args
            let inPipe = Pipe()
            let outPipe = Pipe()
            let errPipe = Pipe()
            proc.standardInput = inPipe
            proc.standardOutput = outPipe
            proc.standardError = errPipe

            do {
                try proc.run()
                self.taskLock.lock()
                self.activeProcesses[requestId] = proc
                self.taskLock.unlock()

                if let data = combinedPrompt.data(using: .utf8) {
                    inPipe.fileHandleForWriting.write(data)
                }
                try? inPipe.fileHandleForWriting.close()

                let sem = DispatchSemaphore(value: 0)
                proc.terminationHandler = { _ in sem.signal() }
                let waitRes = sem.wait(timeout: .now() + 180.0)

                self.taskLock.lock()
                self.activeProcesses.removeValue(forKey: requestId)
                self.taskLock.unlock()

                if waitRes == .timedOut {
                    proc.terminate()
                    if let tmp = tempOutputURL { try? FileManager.default.removeItem(at: tmp) }
                    self.resolveJS(id: id, ok: false, payload: ["error": "`\(binaryName)` CLI timed out after 180 seconds."])
                    return
                }

                let outData = outPipe.fileHandleForReading.readDataToEndOfFile()
                let errData = errPipe.fileHandleForReading.readDataToEndOfFile()
                let stdoutText = String(data: outData, encoding: .utf8) ?? ""
                let stderrText = String(data: errData, encoding: .utf8) ?? ""

                var resultText = stdoutText
                if let tmp = tempOutputURL {
                    if let fileText = try? String(contentsOf: tmp, encoding: .utf8), !fileText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                        resultText = fileText
                    }
                    try? FileManager.default.removeItem(at: tmp)
                }

                guard proc.terminationStatus == 0 else {
                    let detail = [stderrText, stdoutText]
                        .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
                        .first { !$0.isEmpty } ?? "Exit code \(proc.terminationStatus)"
                    self.resolveJS(id: id, ok: false, payload: [
                        "error": "`\(binaryName)` CLI failed (\(proc.terminationStatus)): \(String(detail.prefix(500)))"
                    ])
                    return
                }

                let trimmed = resultText.trimmingCharacters(in: .whitespacesAndNewlines)
                if trimmed.isEmpty {
                    self.resolveJS(id: id, ok: false, payload: [
                        "error": "`\(binaryName)` CLI returned an empty response. Make sure you are signed in by running `\(binaryName)` in Terminal."
                    ])
                    return
                }

                self.resolveJS(id: id, ok: true, payload: ["text": trimmed])
            } catch {
                if let tmp = tempOutputURL { try? FileManager.default.removeItem(at: tmp) }
                self.resolveJS(id: id, ok: false, payload: [
                    "error": "Failed to launch `\(binaryName)`: \(error.localizedDescription)"
                ])
            }
        }
    }

    private func handleOpenExternal(id: String, params: [String: Any]) {
        guard let raw = params["url"] as? String,
              let url = URL(string: raw),
              let scheme = url.scheme?.lowercased(),
              scheme == "https" || scheme == "http" else {
            resolveJS(id: id, ok: false, payload: ["error": "Invalid URL"])
            return
        }
        DispatchQueue.main.async {
            NSWorkspace.shared.open(url)
        }
        resolveJS(id: id, ok: true, payload: ["opened": true])
    }

    // MARK: Real Lean 4 Compiler Verification (lean / lake env lean)

    private func findExecutable(_ name: String) -> String? {
        let home = FileManager.default.homeDirectoryForCurrentUser.path
        let candidates = [
            "\(home)/.elan/bin/\(name)",
            "/opt/homebrew/bin/\(name)",
            "/usr/local/bin/\(name)",
            "/usr/bin/\(name)",
        ]
        for path in candidates {
            if FileManager.default.isExecutableFile(atPath: path) {
                return path
            }
        }
        return nil
    }

    private func findLakeProjectRoot(for filePath: String?) -> String? {
        guard let fp = filePath, !fp.isEmpty else { return nil }
        var dir = URL(fileURLWithPath: fp).deletingLastPathComponent()
        let fm = FileManager.default
        for _ in 0..<10 {
            let lakeLean = dir.appendingPathComponent("lakefile.lean").path
            let lakeToml = dir.appendingPathComponent("lakefile.toml").path
            if fm.fileExists(atPath: lakeLean) || fm.fileExists(atPath: lakeToml) {
                return dir.path
            }
            let parent = dir.deletingLastPathComponent()
            if parent.path == dir.path { break }
            dir = parent
        }
        return nil
    }

    private func parseLeanDiagnostics(output: String) -> [[String: Any]] {
        let lines = output.components(separatedBy: .newlines)
        // Matches e.g.: <stdin>:12:4: error: unknown identifier 'foo'
        let pattern = #"^.*?:(\d+):(\d+):\s*(error|warning|info|information):\s*(.*)$"#
        let regex = try? NSRegularExpression(pattern: pattern, options: [])

        var diagnostics: [[String: Any]] = []
        for line in lines {
            let range = NSRange(line.startIndex..<line.endIndex, in: line)
            if let match = regex?.firstMatch(in: line, options: [], range: range),
               let rLine = Range(match.range(at: 1), in: line),
               let rCol = Range(match.range(at: 2), in: line),
               let rSev = Range(match.range(at: 3), in: line),
               let rMsg = Range(match.range(at: 4), in: line) {
                let rawSev = String(line[rSev]).lowercased()
                let sev = rawSev == "information" ? "info" : rawSev
                diagnostics.append([
                    "line": Int(line[rLine]) ?? 1,
                    "column": Int(line[rCol]) ?? 1,
                    "severity": sev,
                    "message": String(line[rMsg]).trimmingCharacters(in: .whitespaces),
                    "source": "lean",
                ])
            } else if !diagnostics.isEmpty && !line.trimmingCharacters(in: .whitespaces).isEmpty {
                // Append multi-line diagnostic detail to the previous diagnostic
                var last = diagnostics.removeLast()
                let prev = (last["message"] as? String) ?? ""
                last["message"] = prev + "\n" + line
                diagnostics.append(last)
            }
        }
        return diagnostics
    }

    private func handleVerifyLean(id: String, params: [String: Any]) {
        guard let content = params["content"] as? String else {
            resolveJS(id: id, ok: false, payload: ["error": "Missing Lean source content"])
            return
        }
        let filePath = params["path"] as? String

        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            guard let self = self else { return }
            let start = Date()

            guard let leanBin = self.findExecutable("lean") else {
                self.resolveJS(id: id, ok: true, payload: [
                    "ranCompiler": false,
                    "compilerMessage": "Lean 4 (`lean`) was not found in ~/.elan/bin or PATH. Install Lean via elan to enable live kernel verification.",
                    "diagnostics": [],
                ])
                return
            }

            let home = FileManager.default.homeDirectoryForCurrentUser.path
            var env = ProcessInfo.processInfo.environment
            let existingPath = env["PATH"] ?? "/usr/bin:/bin"
            env["PATH"] = "\(home)/.elan/bin:/opt/homebrew/bin:/usr/local/bin:\(existingPath)"

            // Detect Lean version quickly
            var leanVersion = "Lean 4"
            let verProc = Process()
            verProc.executableURL = URL(fileURLWithPath: leanBin)
            verProc.arguments = ["--version"]
            verProc.environment = env
            let verPipe = Pipe()
            verProc.standardOutput = verPipe
            verProc.standardError = Pipe()
            if (try? verProc.run()) != nil {
                verProc.waitUntilExit()
                let vData = verPipe.fileHandleForReading.readDataToEndOfFile()
                if let vStr = String(data: vData, encoding: .utf8)?.components(separatedBy: .newlines).first?.trimmingCharacters(in: .whitespaces),
                   !vStr.isEmpty {
                    leanVersion = vStr
                }
            }

            let projectRoot = self.findLakeProjectRoot(for: filePath)
            let lakeBin = self.findExecutable("lake")

            let proc = Process()
            proc.environment = env
            if let root = projectRoot, let lake = lakeBin {
                proc.executableURL = URL(fileURLWithPath: lake)
                proc.arguments = ["env", "lean", "--stdin"]
                proc.currentDirectoryURL = URL(fileURLWithPath: root)
            } else {
                proc.executableURL = URL(fileURLWithPath: leanBin)
                proc.arguments = ["--stdin"]
                if let fp = filePath, !fp.isEmpty {
                    proc.currentDirectoryURL = URL(fileURLWithPath: fp).deletingLastPathComponent()
                }
            }

            let inPipe = Pipe()
            let outPipe = Pipe()
            let errPipe = Pipe()
            proc.standardInput = inPipe
            proc.standardOutput = outPipe
            proc.standardError = errPipe

            do {
                try proc.run()
                if let data = content.data(using: .utf8) {
                    inPipe.fileHandleForWriting.write(data)
                }
                try? inPipe.fileHandleForWriting.close()

                // Enforce a 45s timeout so slow builds don't hang forever
                let sem = DispatchSemaphore(value: 0)
                proc.terminationHandler = { _ in sem.signal() }
                let waitResult = sem.wait(timeout: .now() + 45.0)
                if waitResult == .timedOut {
                    proc.terminate()
                    self.resolveJS(id: id, ok: true, payload: [
                        "ranCompiler": true,
                        "leanVersion": leanVersion,
                        "exitCode": -1,
                        "durationMs": Int(Date().timeIntervalSince(start) * 1000),
                        "compilerMessage": "Lean verification timed out after 45 seconds.",
                        "diagnostics": [],
                    ])
                    return
                }

                let outData = outPipe.fileHandleForReading.readDataToEndOfFile()
                let errData = errPipe.fileHandleForReading.readDataToEndOfFile()
                let combined = (String(data: outData, encoding: .utf8) ?? "") + "\n" + (String(data: errData, encoding: .utf8) ?? "")
                let diags = self.parseLeanDiagnostics(output: combined)
                let durationMs = Int(Date().timeIntervalSince(start) * 1000)

                var result: [String: Any] = [
                    "ranCompiler": true,
                    "leanVersion": leanVersion,
                    "exitCode": Int(proc.terminationStatus),
                    "durationMs": durationMs,
                    "diagnostics": diags,
                ]
                if let root = projectRoot {
                    result["projectRoot"] = root
                }
                if diags.isEmpty && proc.terminationStatus != 0 {
                    result["compilerMessage"] = combined.trimmingCharacters(in: .whitespacesAndNewlines)
                }
                self.resolveJS(id: id, ok: true, payload: result)
            } catch {
                self.resolveJS(id: id, ok: true, payload: [
                    "ranCompiler": false,
                    "leanVersion": leanVersion,
                    "compilerMessage": "Failed to launch Lean: \(error.localizedDescription)",
                    "diagnostics": [],
                ])
            }
        }
    }
}

// MARK: - App Delegate

final class AppDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate {
    var window: NSWindow!
    var webView: WKWebView!
    let bridge = NativeBridge()
    private var webReady = false
    private var pendingOpenURL: URL?

    func applicationDidFinishLaunching(_ notification: Notification) {
        setupMenus()
        setupWindow()
        NSApp.activate(ignoringOtherApps: true)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        true
    }

    func application(_ sender: NSApplication, openFile filename: String) -> Bool {
        openExternalFile(URL(fileURLWithPath: filename))
        return true
    }

    func application(_ application: NSApplication, open urls: [URL]) {
        if let first = urls.first {
            openExternalFile(first)
        }
    }

    private func openExternalFile(_ url: URL) {
        if webReady {
            if let dict = try? bridge.readFileDict(at: url) {
                bridge.emitEvent(name: "file:openedExternal", payload: dict)
            }
        } else {
            pendingOpenURL = url
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        webReady = true
        if let url = pendingOpenURL {
            pendingOpenURL = nil
            openExternalFile(url)
        }
    }

    private func setupWindow() {
        let config = WKWebViewConfiguration()
        let contentController = WKUserContentController()
        contentController.add(bridge, name: "nativeBridge")
        config.userContentController = contentController
        config.preferences.setValue(true, forKey: "developerExtrasEnabled")

        let webRoot = resolveWebRoot()
        let schemeHandler = AppBundleSchemeHandler(webRoot: webRoot)
        config.setURLSchemeHandler(schemeHandler, forURLScheme: "leanreviewer")

        let rect = NSRect(x: 0, y: 0, width: 1380, height: 860)
        window = NSWindow(
            contentRect: rect,
            styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
            backing: .buffered,
            defer: false
        )
        window.title = "Lean Reviewer"
        window.titleVisibility = .hidden
        window.titlebarAppearsTransparent = true
        window.minSize = NSSize(width: 900, height: 580)
        window.center()

        webView = WKWebView(frame: window.contentView!.bounds, configuration: config)
        webView.autoresizingMask = [.width, .height]
        webView.navigationDelegate = self
        bridge.webView = webView
        bridge.window = window

        window.contentView?.addSubview(webView)
        window.makeKeyAndOrderFront(nil)

        if let url = URL(string: "leanreviewer://app/index.html") {
            webView.load(URLRequest(url: url))
        }
    }

    private func resolveWebRoot() -> URL {
        if let resURL = Bundle.main.resourceURL?.appendingPathComponent("web", isDirectory: true),
           FileManager.default.fileExists(atPath: resURL.appendingPathComponent("index.html").path) {
            return resURL
        }
        // Fallback for local CLI execution during development
        let cwd = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
        return cwd.appendingPathComponent("dist", isDirectory: true)
    }

    private func setupMenus() {
        let mainMenu = NSMenu()

        // App menu
        let appMenuItem = NSMenuItem()
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "About Lean Reviewer", action: #selector(menuAbout), keyEquivalent: "")
        appMenu.addItem(NSMenuItem.separator())
        appMenu.addItem(withTitle: "Settings…", action: #selector(menuSettings), keyEquivalent: ",")
        appMenu.addItem(NSMenuItem.separator())
        appMenu.addItem(withTitle: "Hide Lean Reviewer", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        appMenu.addItem(withTitle: "Quit Lean Reviewer", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appMenuItem.submenu = appMenu
        mainMenu.addItem(appMenuItem)

        // File menu
        let fileMenuItem = NSMenuItem()
        let fileMenu = NSMenu(title: "File")
        fileMenu.addItem(withTitle: "Open .lean File…", action: #selector(menuOpenFile), keyEquivalent: "o")
        let openFolderItem = NSMenuItem(title: "Open Project Folder…", action: #selector(menuOpenFolder), keyEquivalent: "O")
        openFolderItem.keyEquivalentModifierMask = [.command, .shift]
        fileMenu.addItem(openFolderItem)
        fileMenu.addItem(withTitle: "New Paste / Scratchpad", action: #selector(menuNewScratchpad), keyEquivalent: "n")
        fileMenu.addItem(NSMenuItem.separator())
        fileMenu.addItem(withTitle: "Translate Current File", action: #selector(menuTranslate), keyEquivalent: "r")
        let verifyItem = NSMenuItem(title: "Verify with Lean 4", action: #selector(menuVerifyLean), keyEquivalent: "V")
        verifyItem.keyEquivalentModifierMask = [.command, .shift]
        fileMenu.addItem(verifyItem)
        fileMenu.addItem(NSMenuItem.separator())
        fileMenu.addItem(withTitle: "Export as Markdown (.md)…", action: #selector(menuExportMarkdown), keyEquivalent: "e")
        let exportTexItem = NSMenuItem(title: "Export as LaTeX (.tex)…", action: #selector(menuExportLatex), keyEquivalent: "E")
        exportTexItem.keyEquivalentModifierMask = [.command, .shift]
        fileMenu.addItem(exportTexItem)
        fileMenuItem.submenu = fileMenu
        mainMenu.addItem(fileMenuItem)

        // Edit menu (required for Cmd+C / Cmd+V / Cmd+A inside WKWebView inputs)
        let editMenuItem = NSMenuItem()
        let editMenu = NSMenu(title: "Edit")
        editMenu.addItem(withTitle: "Undo", action: Selector(("undo:")), keyEquivalent: "z")
        editMenu.addItem(withTitle: "Redo", action: Selector(("redo:")), keyEquivalent: "Z")
        editMenu.addItem(NSMenuItem.separator())
        editMenu.addItem(withTitle: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        editMenu.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        editMenu.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        editMenu.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        editMenuItem.submenu = editMenu
        mainMenu.addItem(editMenuItem)

        // View menu
        let viewMenuItem = NSMenuItem()
        let viewMenu = NSMenu(title: "View")
        viewMenu.addItem(withTitle: "Toggle Sidebar", action: #selector(menuToggleSidebar), keyEquivalent: "b")
        viewMenu.addItem(NSMenuItem.separator())
        viewMenu.addItem(withTitle: "Detail: Overview", action: #selector(menuDetailOverview), keyEquivalent: "1")
        viewMenu.addItem(withTitle: "Detail: Standard", action: #selector(menuDetailStandard), keyEquivalent: "2")
        viewMenu.addItem(withTitle: "Detail: Line-by-Line", action: #selector(menuDetailDetailed), keyEquivalent: "3")
        viewMenuItem.submenu = viewMenu
        mainMenu.addItem(viewMenuItem)

        // Window menu
        let windowMenuItem = NSMenuItem()
        let windowMenu = NSMenu(title: "Window")
        windowMenu.addItem(withTitle: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        windowMenu.addItem(withTitle: "Zoom", action: #selector(NSWindow.performZoom(_:)), keyEquivalent: "")
        windowMenuItem.submenu = windowMenu
        mainMenu.addItem(windowMenuItem)

        NSApp.mainMenu = mainMenu
    }

    @objc private func menuAbout() { bridge.emitEvent(name: "menu:openAbout") }
    @objc private func menuOpenFile() { bridge.emitEvent(name: "menu:openFile") }
    @objc private func menuOpenFolder() { bridge.emitEvent(name: "menu:openFolder") }
    @objc private func menuNewScratchpad() { bridge.emitEvent(name: "menu:newScratchpad") }
    @objc private func menuTranslate() { bridge.emitEvent(name: "menu:translate") }
    @objc private func menuVerifyLean() { bridge.emitEvent(name: "menu:verifyLean") }
    @objc private func menuExportMarkdown() { bridge.emitEvent(name: "menu:exportMarkdown") }
    @objc private func menuExportLatex() { bridge.emitEvent(name: "menu:exportLatex") }
    @objc private func menuSettings() { bridge.emitEvent(name: "menu:openSettings") }
    @objc private func menuToggleSidebar() { bridge.emitEvent(name: "menu:toggleSidebar") }
    @objc private func menuDetailOverview() { bridge.emitEvent(name: "menu:setDetailLevel", payload: "overview") }
    @objc private func menuDetailStandard() { bridge.emitEvent(name: "menu:setDetailLevel", payload: "standard") }
    @objc private func menuDetailDetailed() { bridge.emitEvent(name: "menu:setDetailLevel", payload: "detailed") }
}

// MARK: - Entry Point

let app = NSApplication.shared
app.setActivationPolicy(.regular)
let delegate = AppDelegate()
app.delegate = delegate
app.run()
