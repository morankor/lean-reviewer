export type GlossaryCategory =
  | 'declaration'
  | 'tactic'
  | 'binder'
  | 'syntax'
  | 'symbol'
  | 'type';

export interface LeanGlossaryEntry {
  key: string;
  title: string;
  category: GlossaryCategory;
  summary: string;
  syntaxPattern: string;
  goalEffect?: string;
  example: string;
}

const ENTRIES: LeanGlossaryEntry[] = [
  // Declarations & Structure
  {
    key: 'theorem',
    title: 'theorem',
    category: 'declaration',
    summary: 'Declares a proven mathematical proposition (`Prop`). Lean erases its proof at runtime (proof irrelevance) and checks that the proof term has the stated type.',
    syntaxPattern: 'theorem name (x : T) (h : P x) : Q x := by ...',
    example: 'theorem add_zero (n : ℕ) : n + 0 = n := by rfl',
  },
  {
    key: 'lemma',
    title: 'lemma',
    category: 'declaration',
    summary: 'Mathlib synonym for `theorem`, conventionally used for helper results used to prove larger theorems.',
    syntaxPattern: 'lemma helper_name {a b : ℕ} (h : a ≤ b) : ... := by ...',
    example: 'lemma pos_succ (n : ℕ) : 0 < n + 1 := Nat.succ_pos n',
  },
  {
    key: 'def',
    title: 'def',
    category: 'declaration',
    summary: 'Defines a mathematical object, function, or predicate. Unlike `theorem`, its body is transparent and can be unfolded or computed with.',
    syntaxPattern: 'def name (x : A) : B := body',
    example: 'def square (n : ℕ) : ℕ := n * n',
  },
  {
    key: 'abbrev',
    title: 'abbrev',
    category: 'declaration',
    summary: 'Defines a reducible abbreviation that Lean automatically unfolds during type checking and typeclass search.',
    syntaxPattern: 'abbrev Alias := OriginalType',
    example: 'abbrev RealFn := ℝ → ℝ',
  },
  {
    key: 'structure',
    title: 'structure',
    category: 'declaration',
    summary: 'Defines a record/bundle type with named fields (data + axioms), like defining a mathematical object with properties.',
    syntaxPattern: 'structure Name (α : Type) where\n  field1 : ...\n  axiom1 : ...',
    example: 'structure Point where\n  x : ℝ\n  y : ℝ',
  },
  {
    key: 'inductive',
    title: 'inductive',
    category: 'declaration',
    summary: 'Defines a new data type or inductive predicate by listing all its constructors (base cases and recursive rules).',
    syntaxPattern: 'inductive MyNat\n  | zero : MyNat\n  | succ : MyNat → MyNat',
    example: 'inductive Even : ℕ → Prop\n  | zero : Even 0\n  | step : Even n → Even (n + 2)',
  },
  {
    key: 'class',
    title: 'class',
    category: 'declaration',
    summary: 'Defines a typeclass (like `Group`, `Ring`, `Order`) so Lean can automatically synthesize algebraic structures from `[Group G]`.',
    syntaxPattern: 'class Monoid (M : Type) where ...',
    example: 'variable {G : Type*} [Group G]',
  },
  {
    key: 'instance',
    title: 'instance',
    category: 'declaration',
    summary: 'Registers a concrete implementation of a `class` so Lean finds it automatically whenever `[Class T]` is needed.',
    syntaxPattern: 'instance : Inhabited Point := ⟨0, 0⟩',
    example: 'instance : Add Point := ⟨fun p q => ⟨p.x + q.x, p.y + q.y⟩⟩',
  },
  {
    key: 'example',
    title: 'example',
    category: 'declaration',
    summary: 'An anonymous theorem or value checked by Lean without adding a name to the environment—great for exercises and sanity checks.',
    syntaxPattern: 'example (h : P) : P := h',
    example: 'example : 2 + 2 = 4 := by norm_num',
  },
  {
    key: 'axiom',
    title: 'axiom',
    category: 'declaration',
    summary: 'Asserts a proposition WITHOUT proof. Reviewers should audit every `axiom` carefully because an inconsistent axiom breaks soundness.',
    syntaxPattern: 'axiom my_axiom : P',
    example: 'axiom Classical.choice {α : Sort u} : Nonempty α → α',
  },
  {
    key: 'import',
    title: 'import',
    category: 'declaration',
    summary: 'Loads compiled Lean modules (such as Mathlib libraries) at the top of the file so their definitions, theorems, and tactics are available.',
    syntaxPattern: 'import Mathlib.Data.Nat.Prime.Basic',
    example: 'import Mathlib.Data.Real.Basic',
  },
  {
    key: 'namespace',
    title: 'namespace ... end',
    category: 'declaration',
    summary: 'Groups declarations under a name prefix (e.g., `Euclid.exists_infinite_primes`) to avoid name collisions.',
    syntaxPattern: 'namespace MyTopic\n  ...\nend MyTopic',
    example: 'namespace Euclid ... end Euclid',
  },
  {
    key: 'section',
    title: 'section ... end',
    category: 'declaration',
    summary: 'Scopes `variable` and `open` declarations without adding a name prefix to theorems inside the section.',
    syntaxPattern: 'section\n  variable {G : Type*} [Group G]\nend',
    example: 'section BasicGroup ... end BasicGroup',
  },
  {
    key: 'variable',
    title: 'variable',
    category: 'declaration',
    summary: 'Declares shared parameters (types, hypotheses, typeclasses) that Lean automatically includes in every theorem inside the current section that mentions them.',
    syntaxPattern: 'variable {G : Type*} [Group G]',
    example: 'variable (x y : ℝ) (hx : 0 < x)',
  },
  {
    key: 'open',
    title: 'open',
    category: 'declaration',
    summary: 'Brings names from a namespace into scope so you can write `factorial_pos` instead of `Nat.factorial_pos`.',
    syntaxPattern: 'open Nat Real',
    example: 'open Finset in theorem ...',
  },

  // Core Syntax & Binders
  {
    key: 'by',
    title: ':= by (Tactic Mode)',
    category: 'syntax',
    summary: 'Switches from term mode into interactive **tactic mode**, where you transform the proof goal step by step until no goals remain.',
    syntaxPattern: 'theorem name : Goal := by\n  tactic1\n  tactic2',
    goalEffect: 'Starts a tactic proof block for the expected type after `:`.',
    example: 'theorem id_eq (a : ℕ) : a = a := by rfl',
  },
  {
    key: 'have',
    title: 'have (Intermediate Claim)',
    category: 'syntax',
    summary: 'Introduces a local helper lemma `h : P` inside a proof, proves it, and adds `h` to your context for subsequent steps.',
    syntaxPattern: 'have h : Statement := by\n  proof_of_h',
    goalEffect: 'Creates a subgoal for `Statement`, then adds `h : Statement` as a new hypothesis.',
    example: 'have hpos : 0 < n.factorial := Nat.factorial_pos n',
  },
  {
    key: 'let',
    title: 'let (Local Definition)',
    category: 'syntax',
    summary: 'Binds a local value `m := expr` whose definition stays visible (transparent) throughout the proof.',
    syntaxPattern: 'let m := n.factorial + 1',
    goalEffect: 'Adds `m : T := expr` to the local context.',
    example: 'let δ := ε / |m|',
  },
  {
    key: 'calc',
    title: 'calc (Calculational Proof)',
    category: 'syntax',
    summary: 'Chains a sequence of equalities or inequalities (`=`, `≤`, `<`) step by step, just like an aligned multi-line equation in a math paper.',
    syntaxPattern: 'calc\n  a = b := proof1\n  _ = c := proof2',
    goalEffect: 'Proves a relation between the first LHS and final RHS by transitivity.',
    example: 'calc a = a * 1 := (mul_one a).symm\n  _ = b := ...',
  },
  {
    key: 'fun',
    title: 'fun x => ... (Lambda)',
    category: 'syntax',
    summary: 'Defines an anonymous function $x \\mapsto \\text{body}$.',
    syntaxPattern: 'fun x => m * x + c',
    example: 'ContinuousAtReal (fun x => m * x + c) x₀',
  },
  {
    key: 'show',
    title: 'show (Restate Goal)',
    category: 'syntax',
    summary: 'Explicitly writes out a definitionally equal form of the current goal (great for readability and guiding Lean).',
    syntaxPattern: 'show P',
    goalEffect: 'Replaces the goal with a definitionally equal expression `P`.',
    example: 'show a + 0 = a',
  },
  {
    key: 'suffices',
    title: 'suffices',
    category: 'syntax',
    summary: 'States a sufficient condition `h : P` from which the current goal follows, letting you prove `P` afterwards.',
    syntaxPattern: 'suffices h : P by ...\nproof_of_P',
    goalEffect: 'Splits the proof into (1) proving the goal from `P`, and (2) proving `P`.',
    example: 'suffices h : p ≤ n by exact hp.dvd_factorial.mpr h',
  },
  {
    key: 'sorry',
    title: 'sorry (Unfinished Proof!)',
    category: 'syntax',
    summary: 'Admits ANY goal without proof so a file can still typecheck during drafting. A real verified proof must have **zero** `sorry`s!',
    syntaxPattern: 'sorry',
    goalEffect: 'Closes the goal artificially and emits a compiler warning.',
    example: 'theorem todo : P := by sorry',
  },
  {
    key: '{...}',
    title: '{x : T} (Implicit Binder)',
    category: 'binder',
    summary: 'Curly braces mark **implicit arguments** that Lean infers automatically from context or later hypotheses—you do not pass them explicitly when calling the theorem.',
    syntaxPattern: 'lemma foo {p n : ℕ} (hp : p.Prime) : ...',
    example: 'Applying `le_of_prime_dvd_factorial hp hdvd` infers `p` and `n` automatically.',
  },
  {
    key: '[...]',
    title: '[Class G] (Typeclass Binder)',
    category: 'binder',
    summary: 'Square brackets ask Lean’s **typeclass synthesis** to automatically find algebraic or topological structure on `G` (like `Group G` or `MetricSpace X`).',
    syntaxPattern: 'variable {G : Type*} [Group G]',
    example: 'Inside `[Group G]`, `*`, `1`, and `⁻¹` are automatically available on `G`.',
  },
  {
    key: '⟨...⟩',
    title: '⟨a, b⟩ (Anonymous Constructor / Pattern)',
    category: 'binder',
    summary: 'Angle brackets either **build** a pair/conjunction/existential (`⟨witness, proof⟩`) or **unpack** one in `obtain ⟨x, hx⟩ := ...`.',
    syntaxPattern: 'refine ⟨p, ?_, hp_prime⟩  or  obtain ⟨p, hp, hdvd⟩ := h',
    example: 'To prove `∃ p, n ≤ p ∧ p.Prime`, provide `⟨p, h_le, h_prime⟩`.',
  },
  {
    key: '?_',
    title: '?_ (Placeholder Subgoal)',
    category: 'syntax',
    summary: 'Inside `refine`, `?_` leaves a hole that becomes a new proof goal for the next tactic lines.',
    syntaxPattern: 'refine ⟨p, ?_, hp_prime⟩',
    goalEffect: 'Turns each `?_` hole into a separate subgoal to prove next.',
    example: 'refine ⟨p, ?_, hp_prime⟩ -- leaves proving `n ≤ p` as the remaining goal',
  },
  {
    key: '.mp/.mpr',
    title: '.mp / .mpr (Iff Directions)',
    category: 'syntax',
    summary: 'Given an equivalence `h : P ↔ Q`, `h.mp` (modus ponens) is the forward implication `P → Q`, and `h.mpr` (reverse) is `Q → P`.',
    syntaxPattern: 'h.mp : P → Q    |    h.mpr : Q → P',
    example: 'hp.dvd_factorial.mpr hle   -- from `p ≤ n`, deduce `p ∣ n!`',
  },
  {
    key: '.symm',
    title: '.symm (Symmetry)',
    category: 'syntax',
    summary: 'Flips an equality `a = b` into `b = a` (or reverses any symmetric relation).',
    syntaxPattern: '(mul_one a).symm : a = a * 1',
    example: 'calc a = a * 1 := (mul_one a).symm',
  },

  // Tactics
  {
    key: 'intro',
    title: 'intro',
    category: 'tactic',
    summary: 'Moves universally quantified variables (`∀ x`) or implication premises (`P → Q`) from the goal into your local hypotheses.',
    syntaxPattern: 'intro ε hε',
    goalEffect: 'Goal `∀ ε > 0, P ε` becomes hypotheses `ε : ℝ`, `hε : ε > 0` and goal `P ε`.',
    example: 'intro x hx',
  },
  {
    key: 'obtain',
    title: 'obtain',
    category: 'tactic',
    summary: 'Destructures an existential (`∃ x, P x`), conjunction (`P ∧ Q`), or disjunction from a theorem or hypothesis into named pieces.',
    syntaxPattern: 'obtain ⟨p, hp_prime, hp_dvd⟩ := Nat.exists_prime_and_dvd hm',
    goalEffect: 'Unpacks witnesses and properties directly into local hypotheses.',
    example: 'obtain ⟨δ, hδ_pos, hδ⟩ := hf ε hε',
  },
  {
    key: 'rcases',
    title: 'rcases',
    category: 'tactic',
    summary: 'Recursively splits hypotheses into components (`⟨a, b⟩`) or cases (`h1 | h2`).',
    syntaxPattern: 'rcases h with ⟨x, hx⟩ | hy',
    goalEffect: 'Splits conjunctions/existentials or branches into one subgoal per disjunction case.',
    example: 'rcases h with ⟨h1, h2⟩',
  },
  {
    key: 'cases',
    title: 'cases',
    category: 'tactic',
    summary: 'Performs case analysis on an inductive value, disjunction, or hypothesis.',
    syntaxPattern: 'cases h with | inl h1 => ... | inr h2 => ...',
    goalEffect: 'Creates one subgoal per constructor.',
    example: 'cases n with | zero => ... | succ k => ...',
  },
  {
    key: 'induction',
    title: 'induction',
    category: 'tactic',
    summary: 'Proves a goal by mathematical or structural induction, giving you a base case and an inductive step with induction hypothesis `ih`.',
    syntaxPattern: 'induction n with | zero => ... | succ k ih => ...',
    goalEffect: 'Splits goal into base case and inductive step with hypothesis `ih`.',
    example: 'induction n with | zero => simp | succ k ih => omega',
  },
  {
    key: 'exact',
    title: 'exact',
    category: 'tactic',
    summary: 'Closes the current goal immediately by supplying a proof term whose type matches the goal exactly.',
    syntaxPattern: 'exact proof_term',
    goalEffect: 'Closes the current goal if `proof_term` has the exact goal type.',
    example: 'exact hp_prime.not_dvd_one h_dvd_one',
  },
  {
    key: 'apply',
    title: 'apply',
    category: 'tactic',
    summary: 'Works backward from the goal: matches the conclusion of a lemma against the current goal and leaves its premises as new subgoals.',
    syntaxPattern: 'apply some_lemma',
    goalEffect: 'If `lemma : A → B` and goal is `B`, replaces the goal with `A`.',
    example: 'apply mul_right_cancel_proof _ _ (a * b)',
  },
  {
    key: 'refine',
    title: 'refine',
    category: 'tactic',
    summary: 'Like `exact`, but allows holes (`?_`) that become remaining proof subgoals.',
    syntaxPattern: 'refine ⟨p, ?_, hp_prime⟩',
    goalEffect: 'Partially fills the proof term and turns each `?_` into a new goal.',
    example: 'refine ⟨p, ?_, hp_prime⟩',
  },
  {
    key: 'rw',
    title: 'rw (Rewrite)',
    category: 'tactic',
    summary: 'Rewrites the goal (or a hypothesis via `at h`) using equalities or `↔` lemmas left-to-right (use `← h` for right-to-left).',
    syntaxPattern: 'rw [h1, ← h2]   or   rw [h] at hx',
    goalEffect: 'Replaces matching occurrences of LHS with RHS in the target.',
    example: 'rw [hlin, abs_mul]',
  },
  {
    key: 'simp',
    title: 'simp (Simplifier)',
    category: 'tactic',
    summary: 'Applies Lean’s database of `@[simp]` rewrite lemmas (plus any extra lemmas you list in `[...]`) to simplify the goal.',
    syntaxPattern: 'simp [mul_assoc]   or   simp only [h1, h2]',
    goalEffect: 'Repeatedly simplifies the goal; closes it if it reduces to `True` or `x = x`.',
    example: 'simp [mul_assoc]',
  },
  {
    key: 'simpa',
    title: 'simpa',
    category: 'tactic',
    summary: 'Simplifies BOTH the goal and the given hypothesis `using h`, then closes the goal if they match.',
    syntaxPattern: 'simpa [lemmas] using h',
    goalEffect: 'Simplifies target & `h` and discharges the goal via `h`.',
    example: 'simpa using hsub',
  },
  {
    key: 'by_contra',
    title: 'by_contra (Proof by Contradiction)',
    category: 'tactic',
    summary: 'Assumes the negation of the current goal as a new hypothesis `h` and changes the goal to `False`.',
    syntaxPattern: 'by_contra h',
    goalEffect: 'Goal `P` becomes hypothesis `h : ¬ P` and goal `False`.',
    example: 'by_contra hlt',
  },
  {
    key: 'push_neg',
    title: 'push_neg',
    category: 'tactic',
    summary: 'Pushes logical negations (`¬`) inward across quantifiers (`∀`/`∃`), connectives, and inequalities (e.g. `¬ (n ≤ p)` becomes `p < n`).',
    syntaxPattern: 'push_neg at h',
    goalEffect: 'Turns `¬ (n ≤ p)` into `p < n`, `¬ ∀ x, P x` into `∃ x, ¬ P x`.',
    example: 'push_neg at hlt',
  },
  {
    key: 'use',
    title: 'use (Existential Witness)',
    category: 'tactic',
    summary: 'Supplies concrete witness(es) for an existential goal `∃ x, P x` (and tries to close trivial subgoals).',
    syntaxPattern: 'use witness',
    goalEffect: 'Goal `∃ δ > 0, Q δ` becomes `Q witness` (plus proving `witness > 0`).',
    example: 'use ε / |m|, div_pos hε hpos',
  },
  {
    key: 'omega',
    title: 'omega (Integer/Nat Linear Arithmetic)',
    category: 'tactic',
    summary: 'Decision procedure that automatically proves linear arithmetic goals over `ℕ` and `ℤ` (addition, subtraction, `<`, `≤`, `=`, `≠`, divisibility by constants).',
    syntaxPattern: 'omega',
    goalEffect: 'Closes linear integer/natural-number goals automatically.',
    example: 'have hm : m ≠ 1 := by omega',
  },
  {
    key: 'linarith',
    title: 'linarith (Linear Arithmetic over ℝ/ℚ)',
    category: 'tactic',
    summary: 'Automatically proves linear inequalities and equalities over ordered fields/rings (`ℝ`, `ℚ`, `ℤ`) from hypotheses in context.',
    syntaxPattern: 'linarith',
    goalEffect: 'Derives the goal by linear combination of inequalities in context.',
    example: 'linarith',
  },
  {
    key: 'ring',
    title: 'ring (Commutative Ring Algebra)',
    category: 'tactic',
    summary: 'Proves polynomial / algebraic identities in any commutative ring or semiring (expanding, factoring, reordering sums and products).',
    syntaxPattern: 'ring',
    goalEffect: 'Closes ring identities like `(m * x + c) - (m * x₀ + c) = m * (x - x₀)`.',
    example: 'have hlin : (m * x + c) - (m * x₀ + c) = m * (x - x₀) := by ring',
  },
  {
    key: 'norm_num',
    title: 'norm_num',
    category: 'tactic',
    summary: 'Evaluates concrete numerical expressions and proves numeric equalities/inequalities (including primes, powers, fractions).',
    syntaxPattern: 'norm_num',
    goalEffect: 'Computes and closes concrete arithmetic statements.',
    example: 'example : (2 : ℝ) ^ 10 = 1024 := by norm_num',
  },
  {
    key: 'rfl',
    title: 'rfl (Reflexivity)',
    category: 'tactic',
    summary: 'Closes goals of the form `a = b` where `a` and `b` are definitionally equal after unfolding/reduction.',
    syntaxPattern: 'rfl',
    goalEffect: 'Proves `x = x` up to definitional equality.',
    example: 'theorem id_eq (x : α) : x = x := by rfl',
  },
  {
    key: 'constructor',
    title: 'constructor',
    category: 'tactic',
    summary: 'Splits a conjunction (`P ∧ Q`), biconditional (`P ↔ Q`), or single-constructor structure goal into separate subgoals for each component.',
    syntaxPattern: 'constructor',
    goalEffect: 'Goal `P ∧ Q` splits into two goals: `P` and `Q`.',
    example: 'constructor <;> assumption',
  },
  {
    key: 'by_cases',
    title: 'by_cases',
    category: 'tactic',
    summary: 'Splits the proof into two cases using excluded middle: `h : P` and `h : ¬ P`.',
    syntaxPattern: 'by_cases h : x = 0',
    goalEffect: 'Creates two subgoals, one assuming `P` and one assuming `¬ P`.',
    example: 'by_cases h : n = 0',
  },
  {
    key: 'ext',
    title: 'ext (Extensionality)',
    category: 'tactic',
    summary: 'Applies extensionality lemmas (e.g. two functions are equal if they agree on all inputs `x`, or two sets are equal if they have the same elements).',
    syntaxPattern: 'ext x',
    goalEffect: 'Goal `f = g` becomes `f x = g x` for an arbitrary `x`.',
    example: 'ext x; simp',
  },

  // Unicode Mathematical Symbols
  {
    key: '∀',
    title: '∀ (For All)',
    category: 'symbol',
    summary: 'Universal quantifier ("for every"). Type `\\forall` or `\\all` in Lean editors. In dependent type theory this is also a dependent function type.',
    syntaxPattern: '∀ ε > 0, ...',
    example: '∀ x : ℝ, |x - x₀| < δ → |f x - f x₀| < ε',
  },
  {
    key: '∃',
    title: '∃ (There Exists)',
    category: 'symbol',
    summary: 'Existential quantifier ("there exists"). Type `\\exists` or `\\ex`. Prove with `use` or `refine ⟨witness, proof⟩`; unpack with `obtain ⟨x, hx⟩ := h`.',
    syntaxPattern: '∃ p, n ≤ p ∧ p.Prime',
    example: '∃ δ > 0, ∀ x, ...',
  },
  {
    key: '→',
    title: '→ (Implies / Function Type)',
    category: 'symbol',
    summary: 'Means **function type** (`ℝ → ℝ`) on data types, and **logical implication** (`P → Q`) on propositions (`Prop`). Type `\\to` or `\\r`.',
    syntaxPattern: 'A → B',
    example: '|x - x₀| < δ → |f x - f x₀| < ε',
  },
  {
    key: '↔',
    title: '↔ (If and Only If)',
    category: 'symbol',
    summary: 'Logical equivalence (iff). Type `\\iff`. Use `.mp` for forward (`→`) and `.mpr` for reverse (`←`), or prove with `constructor`.',
    syntaxPattern: 'P ↔ Q',
    example: 'p ∣ n.factorial ↔ p ≤ n',
  },
  {
    key: '∧',
    title: '∧ (Logical And)',
    category: 'symbol',
    summary: 'Logical conjunction ("and"). Type `\\and`. Prove with `⟨h1, h2⟩` or `constructor`; unpack with `obtain ⟨h1, h2⟩ := h` or `h.1` / `h.2`.',
    syntaxPattern: 'P ∧ Q',
    example: 'n ≤ p ∧ p.Prime',
  },
  {
    key: '∨',
    title: '∨ (Logical Or)',
    category: 'symbol',
    summary: 'Logical disjunction ("or"). Type `\\or`. Prove with `left` or `right`; case-split with `rcases h with h1 | h2`.',
    syntaxPattern: 'P ∨ Q',
    example: 'x = 0 ∨ x ≠ 0',
  },
  {
    key: '¬',
    title: '¬ (Logical Not)',
    category: 'symbol',
    summary: 'Logical negation (`¬ P` is defined as `P → False`). Type `\\not`.',
    syntaxPattern: '¬ P',
    example: '¬ (p ∣ 1)',
  },
  {
    key: '∣',
    title: '∣ (Divides)',
    category: 'symbol',
    summary: 'Divisibility relation (`a ∣ b` means `∃ c, b = a * c`). Note: this is the Unicode divides bar `\\|` (U+2223), NOT the ASCII pipe `|`!',
    syntaxPattern: 'p ∣ n.factorial',
    example: 'have h_dvd_one : p ∣ 1 := ...',
  },
  {
    key: 'ℕ',
    title: 'ℕ (Natural Numbers)',
    category: 'type',
    summary: 'Natural numbers `{0, 1, 2, ...}` (`Nat`). **Verification watchout:** Subtraction on `ℕ` is truncated at 0 (`3 - 5 = 0`)!',
    syntaxPattern: 'n : ℕ',
    example: 'theorem exists_infinite_primes (n : ℕ) : ...',
  },
  {
    key: 'ℤ',
    title: 'ℤ (Integers)',
    category: 'type',
    summary: 'All integers `{..., -2, -1, 0, 1, 2, ...}` (`Int`). Unlike `ℕ`, subtraction is standard ring subtraction.',
    syntaxPattern: 'k : ℤ',
    example: 'variable (a b : ℤ)',
  },
  {
    key: 'ℚ',
    title: 'ℚ (Rational Numbers)',
    category: 'type',
    summary: 'Field of rational numbers (`Rat`). Type `\\Q`.',
    syntaxPattern: 'q : ℚ',
    example: 'example : (1 : ℚ) / 2 + 1 / 2 = 1 := by norm_num',
  },
  {
    key: 'ℝ',
    title: 'ℝ (Real Numbers)',
    category: 'type',
    summary: 'Dedekind/Cauchy real numbers from Mathlib (`Real`). Type `\\R`. **Watchout:** Division by zero is defined as `x / 0 = 0` in Lean/Mathlib so division is total!',
    syntaxPattern: 'f : ℝ → ℝ',
    example: 'def ContinuousAtReal (f : ℝ → ℝ) (x₀ : ℝ) : Prop := ...',
  },
  {
    key: 'Prop',
    title: 'Prop (Propositions)',
    category: 'type',
    summary: 'The universe of logical statements (truth-valued claims like `n ≤ p` or `ContinuousAtReal f x₀`).',
    syntaxPattern: 'def MyProperty (x : ℝ) : Prop := ...',
    example: 'def ContinuousAtReal (f : ℝ → ℝ) (x₀ : ℝ) : Prop := ...',
  },
  {
    key: 'Type*',
    title: 'Type* (Polymorphic Universe)',
    category: 'type',
    summary: 'A Mathlib shorthand for `Type u` with a fresh implicit universe level `u`, letting theorems work over types of any size.',
    syntaxPattern: 'variable {G : Type*} [Group G]',
    example: 'variable {G : Type*} [Group G]',
  },
  {
    key: '⁻¹',
    title: '⁻¹ (Multiplicative Inverse)',
    category: 'symbol',
    summary: 'Inverse operation `Inv.inv` (in a `Group` or `Field`). Type `\\^-1`.',
    syntaxPattern: 'c * c⁻¹ = 1',
    example: '(a * b)⁻¹ = b⁻¹ * a⁻¹',
  },
];

const GLOSSARY_MAP = new Map<string, LeanGlossaryEntry>();
for (const entry of ENTRIES) {
  GLOSSARY_MAP.set(entry.key, entry);
}

export function lookupGlossary(token: string): LeanGlossaryEntry | undefined {
  const clean = token.trim();
  if (!clean) return undefined;
  return GLOSSARY_MAP.get(clean);
}

export function getAllGlossaryEntries(): LeanGlossaryEntry[] {
  return ENTRIES;
}

/**
 * Extracts every recognized Lean 4 syntax construct, keyword, tactic, binder,
 * and Unicode symbol present on a single line of Lean code.
 */
export function extractLineSyntaxEntries(line: string): LeanGlossaryEntry[] {
  const found: LeanGlossaryEntry[] = [];
  const seen = new Set<string>();

  const add = (key: string) => {
    if (seen.has(key)) return;
    const entry = GLOSSARY_MAP.get(key);
    if (entry) {
      seen.add(key);
      found.push(entry);
    }
  };

  // Strip line comment portion so comments don't trigger false syntax matches
  const codeOnly = line.replace(/--.*$/, '');

  // Structural / punctuation patterns first
  if (/\{[^}]*:[^}]*\}/.test(codeOnly)) add('{...}');
  if (/\[[^\]]+\]/.test(codeOnly) && !/\brw\s*\[/.test(codeOnly) && !/\bsimp\s*\[/.test(codeOnly) && !/@\[/.test(codeOnly)) {
    add('[...]');
  }
  if (codeOnly.includes('⟨') || codeOnly.includes('⟩')) add('⟨...⟩');
  if (codeOnly.includes('?_')) add('?_');
  if (/\.mpr?\b/.test(codeOnly)) add('.mp/.mpr');
  if (/\.symm\b/.test(codeOnly)) add('.symm');
  if (codeOnly.includes('Type*')) add('Type*');
  if (codeOnly.includes('⁻¹')) add('⁻¹');

  // Words (keywords, tactics, types)
  const words = codeOnly.match(/\b[A-Za-z_][A-Za-z0-9_']*\b/g) ?? [];
  for (const w of words) {
    if (GLOSSARY_MAP.has(w)) {
      add(w);
    }
  }

  // Unicode symbols
  for (const sym of ['∀', '∃', '→', '↔', '∧', '∨', '¬', '∣', 'ℕ', 'ℤ', 'ℚ', 'ℝ']) {
    if (codeOnly.includes(sym)) add(sym);
  }

  return found;
}
