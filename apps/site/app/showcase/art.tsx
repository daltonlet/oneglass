/**
 * Backdrops for the glass. Glass reads the DOM, so these are real elements with gradients, rules
 * and type, not background images or pseudo-elements, which it can't see.
 */
export type ArtKind = 'aurora' | 'type' | 'stripes';

export function Art({ kind, word = 'Glass', className }: { kind: ArtKind; word?: string; className?: string }) {
  return (
    <div className={`art art-${kind}${className ? ` ${className}` : ''}`} aria-hidden="true">
      <div className="art-blob art-blob-a" />
      <div className="art-blob art-blob-b" />
      <div className="art-blob art-blob-c" />
      {kind !== 'aurora' && <div className="art-rules" />}
      {kind === 'type' && <span className="art-word">{word}</span>}
      {kind === 'stripes' && <div className="art-grid" />}
    </div>
  );
}
