/** What every Title Card layout gets from the `title_card` stage. */
export interface TitleCardProps {
  title: string
  subtitle: string
  caption: string
}

export function TitleContinueHint({ className }: { className?: string }) {
  return <span className={className ?? 'pt-4 font-ui text-[11px] font-semibold tracking-widest text-dim/85'}>Click to continue</span>
}
