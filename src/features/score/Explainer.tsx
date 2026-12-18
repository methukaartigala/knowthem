import { MIN_CHECKED } from '../../lib/knowledge'
import { categories } from '../../lib/questions'

/** Plain-language explanation of the two numbers. Shown in full on the ranking page, collapsible on a profile. */
export function Explainer({ className }: { className?: string }) {
  return (
    <div className={className}>
      <h3 className="text-label">Guess accuracy</h3>
      <p className="mt-1 text-label font-normal text-ink-muted">
        When a friend answers a quiz, I compare their answer with what you had already said about them. Right counts 1,
        partly counts ½, wrong counts 0. A guess you were sure about (5 out of 5) counts more than one you weren't (1 out
        of 5), so confident mistakes cost more. Accuracy is the points earned divided by the weight, and it shows once at
        least {MIN_CHECKED} of your guesses have been checked.
      </p>
      <h3 className="mt-3 text-label">Categories covered</h3>
      <p className="mt-1 text-label font-normal text-ink-muted">
        How many of the {categories.length} question categories (favourites, food, habits and so on) have at least one
        answer about them. It says how broad what you know is, not how correct.
      </p>
      <p className="mt-3 text-caption text-ink-faint">The two numbers are kept apart on purpose: broad isn't the same as right.</p>
    </div>
  )
}
