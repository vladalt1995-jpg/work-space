export function Modal({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: string }) {
  if (!open) return null;
  return (
    <div className="ws-sheet" role="dialog" aria-modal="false" aria-labelledby="ws-sheet-title">
      <h4 id="ws-sheet-title">{title}</h4>
      <p>{children}</p>
      <button type="button" className="ws-btn ws-btn-quiet" onClick={onClose}>Закрыть</button>
    </div>
  );
}
