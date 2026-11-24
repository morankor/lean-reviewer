import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Clock,
  FileCode2,
  FilePlus2,
  FolderOpen,
  Sparkles,
} from 'lucide-react';
import { FileTreeNode, OpenDocument } from '../types';
import { SAMPLE_LEAN_FILES } from '../lib/samples';

interface SidebarProps {
  rootName: string | null;
  fileTree: FileTreeNode[];
  recentFiles: { name: string; path: string }[];
  activeDoc: OpenDocument;
  onOpenFile: () => void;
  onOpenFolder: () => void;
  onNewScratchpad: () => void;
  onSelectLocalPath: (path: string) => void;
  onSelectSample: (sampleId: string) => void;
}

const TreeNodeItem: React.FC<{
  node: FileTreeNode;
  depth: number;
  activePath?: string;
  onSelect: (path: string) => void;
}> = ({ node, depth, activePath, onSelect }) => {
  const [expanded, setExpanded] = useState(depth < 2);

  if (node.isDirectory) {
    return (
      <div>
        <button
          type="button"
          className="tree-item tree-folder"
          style={{ paddingLeft: `${10 + depth * 14}px` }}
          onClick={() => setExpanded((e) => !e)}
        >
          {expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          <span className="tree-label">{node.name}</span>
        </button>
        {expanded &&
          node.children?.map((child) => (
            <TreeNodeItem
              key={child.path}
              node={child}
              depth={depth + 1}
              activePath={activePath}
              onSelect={onSelect}
            />
          ))}
      </div>
    );
  }

  const isActive = activePath === node.path;
  return (
    <button
      type="button"
      className={`tree-item tree-file ${isActive ? 'active' : ''}`}
      style={{ paddingLeft: `${12 + depth * 14}px` }}
      onClick={() => onSelect(node.path)}
      title={node.path}
    >
      <FileCode2 size={13} className="tree-file-icon" />
      <span className="tree-label">{node.name}</span>
    </button>
  );
};

export const Sidebar: React.FC<SidebarProps> = ({
  rootName,
  fileTree,
  recentFiles,
  activeDoc,
  onOpenFile,
  onOpenFolder,
  onNewScratchpad,
  onSelectLocalPath,
  onSelectSample,
}) => {
  return (
    <aside className="sidebar">
      <div className="sidebar-actions">
        <button type="button" className="sidebar-action-btn" onClick={onOpenFile} title="Open .lean file (⌘O)">
          <FileCode2 size={14} />
          <span>Open File</span>
        </button>
        <button type="button" className="sidebar-action-btn" onClick={onOpenFolder} title="Open project folder (⌘⇧O)">
          <FolderOpen size={14} />
          <span>Open Folder</span>
        </button>
        <button type="button" className="sidebar-action-btn" onClick={onNewScratchpad} title="Paste Lean 4 code (⌘N)">
          <FilePlus2 size={14} />
          <span>Paste / Scratchpad</span>
        </button>
      </div>

      <div className="sidebar-scroll">
        {fileTree.length > 0 && (
          <div className="sidebar-section">
            <div className="sidebar-section-title">
              <FolderOpen size={12} />
              <span>{rootName || 'Project'}</span>
            </div>
            <div className="tree-list">
              {fileTree.map((node) => (
                <TreeNodeItem
                  key={node.path}
                  node={node}
                  depth={0}
                  activePath={activeDoc.path}
                  onSelect={onSelectLocalPath}
                />
              ))}
            </div>
          </div>
        )}

        {recentFiles.length > 0 && (
          <div className="sidebar-section">
            <div className="sidebar-section-title">
              <Clock size={12} />
              <span>Recent Files</span>
            </div>
            <div className="tree-list">
              {recentFiles.map((rf) => (
                <button
                  key={rf.path}
                  type="button"
                  className={`tree-item tree-file ${activeDoc.path === rf.path ? 'active' : ''}`}
                  onClick={() => onSelectLocalPath(rf.path)}
                  title={rf.path}
                >
                  <FileCode2 size={13} className="tree-file-icon" />
                  <span className="tree-label">{rf.name}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="sidebar-section">
          <div className="sidebar-section-title">
            <Sparkles size={12} />
            <span>Examples</span>
          </div>
          <div className="tree-list">
            {SAMPLE_LEAN_FILES.map((sample) => {
              const isActive = activeDoc.id === sample.doc.id;
              return (
                <button
                  key={sample.doc.id}
                  type="button"
                  className={`sample-item ${isActive ? 'active' : ''}`}
                  onClick={() => onSelectSample(sample.doc.id)}
                >
                  <div className="sample-item-name">
                    <FileCode2 size={13} className="tree-file-icon" />
                    <span>{sample.doc.name}</span>
                  </div>
                  <div className="sample-item-sub">{sample.subtitle}</div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </aside>
  );
};
