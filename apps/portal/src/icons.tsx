export function Icon({ name, size = 18, className }: { name: string; size?: number; className?: string }) {
  return <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
    <use href={`/brand/icons.svg#cm-${name}`}/>
  </svg>
}
