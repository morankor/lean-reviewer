import { DetailLevel, OpenDocument, ReviewDocument } from '../types';

export interface SampleLeanEntry {
  doc: OpenDocument;
  subtitle: string;
  precomputedReview: Partial<Record<DetailLevel, ReviewDocument>>;
}

const EUCLID_CODE = `import Mathlib.Data.Nat.Prime.Basic
import Mathlib.Data.Nat.Factorial.Basic

/-!
# Infinitude of Primes (Euclid's Theorem)

A classic proof that for every natural number $n$, there exists a prime $p \\ge n$.
-/

namespace Euclid

/-- Helper lemma: if a prime $p$ divides $n!$, then $p \\le n$. -/
lemma le_of_prime_dvd_factorial {p n : ℕ} (hp : p.Prime) (hdvd : p ∣ n.factorial) :
    p ≤ n := by
  exact (hp.dvd_factorial).mp hdvd

/-- Euclid's theorem: there are infinitely many primes. -/
theorem exists_infinite_primes (n : ℕ) : ∃ p, n ≤ p ∧ p.Prime := by
  let m := n.factorial + 1
  have hm : m ≠ 1 := by
    have hpos : 0 < n.factorial := Nat.factorial_pos n
    omega
  obtain ⟨p, hp_prime, hp_dvd⟩ := Nat.exists_prime_and_dvd hm
  refine ⟨p, ?_, hp_prime⟩
  by_contra hlt
  push_neg at hlt
  have h_dvd_fact : p ∣ n.factorial := by
    exact hp_prime.dvd_factorial.mpr (Nat.le_of_lt hlt)
  have h_dvd_one : p ∣ 1 := by
    have hsub : p ∣ (n.factorial + 1) - n.factorial := Nat.dvd_sub hp_dvd h_dvd_fact
    simpa using hsub
  exact hp_prime.not_dvd_one h_dvd_one

end Euclid`;

const EUCLID_REVIEW_STANDARD: ReviewDocument = {
  title: "Infinitude of Primes (Euclid's Theorem)",
  summary:
    "This file formalizes Euclid's classical proof that there are infinitely many prime numbers. Using the factorial construction $m = n! + 1$, it proves that for every natural number $n \\in \\mathbb{N}$, there exists a prime $p \\ge n$.",
  detailLevel: 'standard',
  provider: 'sample',
  model: 'Built-in Sample',
  generatedAt: '2026-11-24T00:00:00.000Z',
  sections: [
    {
      id: 'sample-sec-1',
      kind: 'setup',
      name: 'Imports & Namespace',
      displayTitle: 'Prerequisites & Module Setup',
      startLine: 1,
      endLine: 10,
      statementMarkdown:
        'Imports basic properties of prime numbers (`Nat.Prime`) and factorials (`Nat.factorial`) from Mathlib, and opens the `Euclid` namespace.',
      proofSteps: [],
    },
    {
      id: 'sample-sec-2',
      kind: 'lemma',
      name: 'le_of_prime_dvd_factorial',
      displayTitle: 'Lemma: Prime Divisors of a Factorial',
      startLine: 12,
      endLine: 15,
      statementMarkdown:
        'Let $p, n \\in \\mathbb{N}$. If $p$ is prime and $p \\mid n!$, then\n$$p \\le n.$$',
      intuition:
        'Because $n! = 1 \\cdot 2 \\cdots n$ is a product of integers at most $n$, no prime larger than $n$ can divide it.',
      proofSteps: [
        {
          id: 'sample-step-2-1',
          startLine: 15,
          endLine: 15,
          label: 'Apply characterization of prime divisors of n!',
          explanationMarkdown:
            'Follows directly from the standard equivalence $p \\mid n! \\iff p \\le n$ for any prime $p$ (`Nat.Prime.dvd_factorial`).',
        },
      ],
    },
    {
      id: 'sample-sec-3',
      kind: 'theorem',
      name: 'exists_infinite_primes',
      displayTitle: "Theorem: Euclid's Infinitude of Primes",
      startLine: 17,
      endLine: 34,
      statementMarkdown:
        'For every natural number $n \\in \\mathbb{N}$, there exists a prime number $p$ such that\n$$p \\ge n.$$',
      intuition:
        'Any prime factor of $n! + 1$ cannot be $\\le n$, otherwise it would divide both $n!$ and $n! + 1$ and hence divide $1$.',
      proofSteps: [
        {
          id: 'sample-step-3-1',
          startLine: 19,
          endLine: 22,
          label: 'Construct m = n! + 1 and show m ≠ 1',
          explanationMarkdown:
            'Define $m = n! + 1$. Since $n! > 0$ for all $n \\in \\mathbb{N}$, we have $m \\ge 2$, and in particular $m \\neq 1$.',
        },
        {
          id: 'sample-step-3-2',
          startLine: 23,
          endLine: 24,
          label: 'Pick a prime factor p of m',
          explanationMarkdown:
            'Because $m \\neq 1$, $m$ admits at least one prime divisor $p$ with $p \\mid (n! + 1)$. We claim this $p$ satisfies $n \\le p$.',
        },
        {
          id: 'sample-step-3-3',
          startLine: 25,
          endLine: 28,
          label: 'Assume p < n for contradiction',
          explanationMarkdown:
            'Suppose toward a contradiction that $p < n$. Then $p \\le n$, so $p$ divides the product $n! = 1 \\cdot 2 \\cdots n$.',
        },
        {
          id: 'sample-step-3-4',
          startLine: 29,
          endLine: 32,
          label: 'Derive p | 1 and reach contradiction',
          explanationMarkdown:
            'Since $p \\mid (n! + 1)$ and $p \\mid n!$, $p$ divides their difference $(n! + 1) - n! = 1$. This contradicts the primality of $p$, since no prime divides $1$.',
        },
      ],
    },
  ],
};

const GROUP_CODE = `import Mathlib.Algebra.Group.Defs

/-!
# Basic Group Theory Identities

A self-contained derivation of right cancellation and uniqueness of the identity element
in an arbitrary group $G$.
-/

section BasicGroup

variable {G : Type*} [Group G]

/-- Every element in a group satisfies right cancellation. -/
theorem mul_right_cancel_proof (a b c : G) (h : a * c = b * c) : a = b := by
  calc
    a = a * 1           := (mul_one a).symm
    _ = a * (c * c⁻¹)   := by rw [mul_inv_cancel]
    _ = (a * c) * c⁻¹   := (mul_assoc a c c⁻¹).symm
    _ = (b * c) * c⁻¹   := by rw [h]
    _ = b * (c * c⁻¹)   := mul_assoc b c c⁻¹
    _ = b * 1           := by rw [mul_inv_cancel]
    _ = b               := mul_one b

/-- If e acts as a left identity for even a single element a, then e = 1. -/
theorem left_id_unique (e a : G) (he : e * a = a) : e = 1 := by
  have h : e * a = 1 * a := by
    rw [he, one_mul]
  exact mul_right_cancel_proof e 1 a h

/-- The inverse of a product reverses the order of factors: (a * b)⁻¹ = b⁻¹ * a⁻¹. -/
theorem mul_inv_rev_proof (a b : G) : (a * b)⁻¹ = b⁻¹ * a⁻¹ := by
  apply mul_right_cancel_proof _ _ (a * b)
  calc
    (a * b)⁻¹ * (a * b) = 1                     := inv_mul_cancel (a * b)
    _ = b⁻¹ * b                                 := (inv_mul_cancel b).symm
    _ = b⁻¹ * (1 * b)                           := by rw [one_mul]
    _ = b⁻¹ * ((a⁻¹ * a) * b)                   := by rw [inv_mul_cancel]
    _ = (b⁻¹ * a⁻¹) * (a * b)                   := by simp [mul_assoc]

end BasicGroup`;

const GROUP_REVIEW_STANDARD: ReviewDocument = {
  title: 'Basic Group Theory Identities',
  summary:
    'Working over an arbitrary group $(G, \\cdot, 1, {}^{-1})$, this file proves three foundational algebraic laws from first principles: right cancellation, uniqueness of the identity element, and the socks-and-shoes rule $(ab)^{-1} = b^{-1}a^{-1}$.',
  detailLevel: 'standard',
  provider: 'sample',
  model: 'Built-in Sample',
  generatedAt: '2026-11-24T00:00:00.000Z',
  sections: [
    {
      id: 'grp-sec-1',
      kind: 'setup',
      name: 'BasicGroup',
      displayTitle: 'Ambient Group Setting',
      startLine: 1,
      endLine: 13,
      statementMarkdown:
        'Fixes an arbitrary type $G$ equipped with a group structure `[Group G]` (associative multiplication, identity $1$, and two-sided inverses $x^{-1}$).',
      proofSteps: [],
    },
    {
      id: 'grp-sec-2',
      kind: 'theorem',
      name: 'mul_right_cancel_proof',
      displayTitle: 'Theorem: Right Cancellation Law',
      startLine: 14,
      endLine: 23,
      statementMarkdown:
        'For all $a, b, c \\in G$, if $ac = bc$, then $a = b$.',
      intuition: 'Multiply both sides of $ac = bc$ on the right by $c^{-1}$ and re-associate.',
      proofSteps: [
        {
          id: 'grp-step-2-1',
          startLine: 16,
          endLine: 19,
          label: 'Insert c · c⁻¹ and re-associate',
          explanationMarkdown:
            'Rewrite $a = a \\cdot 1 = a(c c^{-1}) = (ac) c^{-1}$ using the identity, right inverse, and associativity axioms.',
        },
        {
          id: 'grp-step-2-2',
          startLine: 20,
          endLine: 23,
          label: 'Substitute hypothesis and simplify to b',
          explanationMarkdown:
            'Substitute $ac = bc$ to obtain $(bc)c^{-1} = b(cc^{-1}) = b \\cdot 1 = b$.',
        },
      ],
    },
    {
      id: 'grp-sec-3',
      kind: 'theorem',
      name: 'left_id_unique',
      displayTitle: 'Theorem: Uniqueness of the Identity Element',
      startLine: 25,
      endLine: 29,
      statementMarkdown:
        'If $e, a \\in G$ satisfy $ea = a$, then $e = 1$.',
      intuition: 'Comparing $ea = a$ with $1 \\cdot a = a$ allows us to cancel $a$ on the right.',
      proofSteps: [
        {
          id: 'grp-step-3-1',
          startLine: 27,
          endLine: 29,
          label: 'Equate with 1 · a and cancel a',
          explanationMarkdown:
            'Since $ea = a = 1 \\cdot a$, applying right cancellation (`mul_right_cancel_proof`) immediately yields $e = 1$.',
        },
      ],
    },
    {
      id: 'grp-sec-4',
      kind: 'theorem',
      name: 'mul_inv_rev_proof',
      displayTitle: 'Theorem: Inverse of a Product (Socks-and-Shoes)',
      startLine: 31,
      endLine: 39,
      statementMarkdown:
        'For all $a, b \\in G$,\n$$(ab)^{-1} = b^{-1} a^{-1}.$$',
      intuition: 'Both $(ab)^{-1}$ and $b^{-1}a^{-1}$ yield $1$ when multiplied on the right by $ab$.',
      proofSteps: [
        {
          id: 'grp-step-4-1',
          startLine: 33,
          endLine: 33,
          label: 'Reduce via right cancellation by ab',
          explanationMarkdown:
            'By right cancellation, it suffices to show $(ab)^{-1}(ab) = (b^{-1}a^{-1})(ab)$.',
        },
        {
          id: 'grp-step-4-2',
          startLine: 34,
          endLine: 39,
          label: 'Expand 1 into inner inverse pairs',
          explanationMarkdown:
            'The left-hand side is $1 = b^{-1}b = b^{-1}(1 \\cdot b) = b^{-1}((a^{-1}a)b) = (b^{-1}a^{-1})(ab)$ by associativity.',
        },
      ],
    },
  ],
};

const CONTINUITY_CODE = `import Mathlib.Data.Real.Basic

/-!
# Epsilon-Delta Continuity of Linear Functions

Proves directly from the $\\varepsilon$-$\\delta$ definition that every affine function
$f(x) = mx + c$ with $m \\neq 0$ is continuous everywhere on $\\mathbb{R}$.
-/

/-- Standard ε-δ continuity of a real function at a point x₀. -/
def ContinuousAtReal (f : ℝ → ℝ) (x₀ : ℝ) : Prop :=
  ∀ ε > 0, ∃ δ > 0, ∀ x : ℝ, |x - x₀| < δ → |f x - f x₀| < ε

/-- Every non-constant affine function f(x) = m * x + c is continuous at every x₀ ∈ ℝ. -/
theorem linear_continuous (m c x₀ : ℝ) (hm : m ≠ 0) :
    ContinuousAtReal (fun x => m * x + c) x₀ := by
  intro ε hε
  have hpos : 0 < |m| := abs_pos.mpr hm
  use ε / |m|, div_pos hε hpos
  intro x hx
  have hfactor : |(m * x + c) - (m * x₀ + c)| = |m| * |x - x₀| := by
    have hlin : (m * x + c) - (m * x₀ + c) = m * (x - x₀) := by ring
    rw [hlin, abs_mul]
  rw [hfactor]
  have hlt : |m| * |x - x₀| < |m| * (ε / |m|) := by
    exact mul_lt_mul_of_pos_left hx hpos
  have hcancel : |m| * (ε / |m|) = ε := by
    exact mul_div_cancel₀ ε (ne_of_gt hpos)
  linarith`;

const CONTINUITY_REVIEW_STANDARD: ReviewDocument = {
  title: 'Epsilon–Delta Continuity of Affine Functions',
  summary:
    'Defines real continuity at a point using the classical $\\varepsilon$–$\\delta$ criterion and proves that every affine function $f(x) = mx + c$ (with $m \\neq 0$) is continuous at every $x_0 \\in \\mathbb{R}$.',
  detailLevel: 'standard',
  provider: 'sample',
  model: 'Built-in Sample',
  generatedAt: '2026-11-24T00:00:00.000Z',
  sections: [
    {
      id: 'cont-sec-1',
      kind: 'definition',
      name: 'ContinuousAtReal',
      displayTitle: 'Definition: Continuity at a Point',
      startLine: 10,
      endLine: 12,
      statementMarkdown:
        'A function $f : \\mathbb{R} \\to \\mathbb{R}$ is **continuous at $x_0 \\in \\mathbb{R}$** if for every $\\varepsilon > 0$ there exists $\\delta > 0$ such that\n$$\\forall x \\in \\mathbb{R},\\quad |x - x_0| < \\delta \\implies |f(x) - f(x_0)| < \\varepsilon.$$',
      intuition: 'Outputs can be kept arbitrarily close to $f(x_0)$ by choosing inputs sufficiently close to $x_0$.',
      proofSteps: [],
    },
    {
      id: 'cont-sec-2',
      kind: 'theorem',
      name: 'linear_continuous',
      displayTitle: 'Theorem: Continuity of f(x) = mx + c',
      startLine: 14,
      endLine: 29,
      statementMarkdown:
        'Let $m, c, x_0 \\in \\mathbb{R}$ with $m \\neq 0$. Then the affine function $f(x) = mx + c$ is continuous at $x_0$.',
      intuition: 'Since the slope scales distances by $|m|$, choosing $\\delta = \\varepsilon / |m|$ guarantees $|f(x) - f(x_0)| < \\varepsilon$.',
      proofSteps: [
        {
          id: 'cont-step-2-1',
          startLine: 17,
          endLine: 19,
          label: 'Choose δ = ε / |m|',
          explanationMarkdown:
            'Given $\\varepsilon > 0$, note that $|m| > 0$ because $m \\neq 0$. Set $\\delta = \\frac{\\varepsilon}{|m|} > 0$.',
        },
        {
          id: 'cont-step-2-2',
          startLine: 20,
          endLine: 24,
          label: 'Factor out the slope |m|',
          explanationMarkdown:
            'For any $x$ with $|x - x_0| < \\delta$, algebraic simplification gives $|(mx + c) - (mx_0 + c)| = |m(x - x_0)| = |m| \\cdot |x - x_0|$.',
        },
        {
          id: 'cont-step-2-3',
          startLine: 25,
          endLine: 29,
          label: 'Bound by ε and conclude',
          explanationMarkdown:
            'Multiplying $|x - x_0| < \\frac{\\varepsilon}{|m|}$ by the positive number $|m|$ yields $|m| \\cdot |x - x_0| < |m| \\cdot \\frac{\\varepsilon}{|m|} = \\varepsilon$.',
        },
      ],
    },
  ],
};

const STANDALONE_NAT_CODE = `/-!
# Self-Contained Lean 4 Arithmetic & Logic Proofs

This file uses **zero external imports** so you can click **Verify** immediately
to watch your local Lean 4 kernel typecheck every proof!
-/

/-- Inductive definition of even natural numbers. -/
inductive IsEven : Nat → Prop where
  | zero : IsEven 0
  | addTwo {n : Nat} : IsEven n → IsEven (n + 2)

/-- Double of any natural number is even (proved by induction). -/
theorem double_is_even (n : Nat) : IsEven (2 * n) := by
  induction n with
  | zero =>
    exact IsEven.zero
  | succ k ih =>
    have h : 2 * (k + 1) = 2 * k + 2 := by omega
    rw [h]
    exact IsEven.addTwo ih

/-- Sum of two even numbers is even. -/
theorem even_add {a b : Nat} (ha : IsEven a) (hb : IsEven b) :
    IsEven (a + b) := by
  induction ha with
  | zero =>
    simp
    exact hb
  | @addTwo n _ ih =>
    have h : (n + 2) + b = (n + b) + 2 := by omega
    rw [h]
    exact IsEven.addTwo ih

/-- Classic De Morgan law for propositions. -/
theorem not_or_iff (P Q : Prop) : ¬ (P ∨ Q) ↔ ¬ P ∧ ¬ Q := by
  constructor
  · intro h
    exact ⟨fun hp => h (Or.inl hp), fun hq => h (Or.inr hq)⟩
  · intro ⟨hnp, hnq⟩ hpq
    cases hpq with
    | inl hp => exact hnp hp
    | inr hq => exact hnq hq`;

const STANDALONE_NAT_REVIEW: ReviewDocument = {
  title: 'Self-Contained Lean 4 Arithmetic & Logic Proofs',
  summary:
    'A pure Lean 4 module (no Mathlib required) that defines evenness inductively, proves that $2n$ is even and that the sum of two even numbers is even, and establishes De Morgan’s law $\\neg(P \\lor Q) \\iff (\\neg P \\land \\neg Q)$. Click **Verify** to run your local Lean 4 kernel on it.',
  detailLevel: 'standard',
  provider: 'sample',
  model: 'Built-in Sample',
  generatedAt: '2026-11-24T00:00:00.000Z',
  sections: [
    {
      id: 'nat-sec-1',
      kind: 'inductive',
      name: 'IsEven',
      displayTitle: 'Inductive Predicate: Even Natural Numbers',
      startLine: 8,
      endLine: 11,
      statementMarkdown:
        'A natural number $n \\in \\mathbb{N}$ satisfies $\\mathrm{IsEven}(n)$ if it is generated by two rules:\n- **Base case:** $0$ is even.\n- **Step rule:** If $n$ is even, then $n + 2$ is even.',
      intuition: 'Captures even numbers structurally without needing division or modulo.',
      proofSteps: [],
    },
    {
      id: 'nat-sec-2',
      kind: 'theorem',
      name: 'double_is_even',
      displayTitle: 'Theorem: Every Double 2n Is Even',
      startLine: 13,
      endLine: 21,
      statementMarkdown: 'For every $n \\in \\mathbb{N}$, $\\mathrm{IsEven}(2n)$.',
      intuition: 'Induction on $n$: $2 \\cdot 0 = 0$ is even, and incrementing $n$ adds $2$.',
      proofSteps: [
        {
          id: 'nat-step-2-1',
          startLine: 15,
          endLine: 17,
          label: 'Base case n = 0',
          explanationMarkdown: 'When $n = 0$, $2 \\cdot 0 = 0$, which satisfies `IsEven.zero`.',
        },
        {
          id: 'nat-step-2-2',
          startLine: 18,
          endLine: 21,
          label: 'Inductive step n = k + 1',
          explanationMarkdown:
            'Assume $\\mathrm{IsEven}(2k)$. Since $2(k+1) = 2k + 2$, applying `IsEven.addTwo` to the induction hypothesis yields $\\mathrm{IsEven}(2(k+1))$.',
        },
      ],
    },
    {
      id: 'nat-sec-3',
      kind: 'theorem',
      name: 'even_add',
      displayTitle: 'Theorem: Sum of Two Even Numbers Is Even',
      startLine: 23,
      endLine: 32,
      statementMarkdown:
        'If $a, b \\in \\mathbb{N}$ are both even, then $a + b$ is even.',
      intuition: 'Perform structural induction on the derivation that $a$ is even.',
      proofSteps: [
        {
          id: 'nat-step-3-1',
          startLine: 26,
          endLine: 28,
          label: 'Base case a = 0',
          explanationMarkdown: 'Since $0 + b = b$ and $b$ is even, the claim holds immediately.',
        },
        {
          id: 'nat-step-3-2',
          startLine: 29,
          endLine: 32,
          label: 'Inductive step a = n + 2',
          explanationMarkdown:
            'By the induction hypothesis, $n + b$ is even. Rewriting $(n + 2) + b = (n + b) + 2$ lets us apply `IsEven.addTwo`.',
        },
      ],
    },
    {
      id: 'nat-sec-4',
      kind: 'theorem',
      name: 'not_or_iff',
      displayTitle: 'Theorem: De Morgan’s Law for Disjunction',
      startLine: 34,
      endLine: 42,
      statementMarkdown:
        'For any propositions $P$ and $Q$,\n$$\\neg(P \\lor Q) \\iff (\\neg P \\land \\neg Q).$$',
      intuition: 'A disjunction is false precisely when neither disjunct holds.',
      proofSteps: [
        {
          id: 'nat-step-4-1',
          startLine: 36,
          endLine: 38,
          label: 'Forward direction (⇒)',
          explanationMarkdown:
            'Given $h : \\neg(P \\lor Q)$, if $P$ held then $P \\lor Q$ would hold (contradiction), and similarly for $Q$. Thus $\\neg P \\land \\neg Q$.',
        },
        {
          id: 'nat-step-4-2',
          startLine: 39,
          endLine: 42,
          label: 'Reverse direction (⇐)',
          explanationMarkdown:
            'Given $\\neg P$ and $\\neg Q$, assume $P \\lor Q$ and split into cases: $P$ contradicts $\\neg P$, and $Q$ contradicts $\\neg Q$.',
        },
      ],
    },
  ],
};

export const SAMPLE_LEAN_FILES: SampleLeanEntry[] = [
  {
    doc: {
      id: 'sample-standalone-nat',
      name: 'EvenAndLogic.lean',
      content: STANDALONE_NAT_CODE,
      isSample: true,
    },
    subtitle: 'Pure Lean 4 · Ready to Verify ✓',
    precomputedReview: {
      standard: STANDALONE_NAT_REVIEW,
    },
  },
  {
    doc: {
      id: 'sample-euclid',
      name: 'InfinitudeOfPrimes.lean',
      content: EUCLID_CODE,
      isSample: true,
    },
    subtitle: "Euclid's theorem · Number theory",
    precomputedReview: {
      standard: EUCLID_REVIEW_STANDARD,
    },
  },
  {
    doc: {
      id: 'sample-group',
      name: 'BasicGroupTheory.lean',
      content: GROUP_CODE,
      isSample: true,
    },
    subtitle: 'Cancellation & inverses · Algebra',
    precomputedReview: {
      standard: GROUP_REVIEW_STANDARD,
    },
  },
  {
    doc: {
      id: 'sample-continuity',
      name: 'EpsilonDeltaContinuity.lean',
      content: CONTINUITY_CODE,
      isSample: true,
    },
    subtitle: 'ε–δ proof · Real analysis',
    precomputedReview: {
      standard: CONTINUITY_REVIEW_STANDARD,
    },
  },
];
