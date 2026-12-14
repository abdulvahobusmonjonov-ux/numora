import { IdentifierCard } from '../components/generator/IdentifierCard'
import { PageHeader } from '../components/ui/PageHeader'

export function GeneratorPage() {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Generator" description="Fictional  test identifiers. Copied identifiers are used up; skipped identifiers return to the pool." />
      <IdentifierCard />
    </div>
  )
}
