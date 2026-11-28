/** The one loading indicator: a soft glowing ring. */
export default function Loader({ className = "" }: { className?: string }) {
  return (
    <div className={`m-loader ${className}`} role="status" aria-label="Loading">
      <i />
    </div>
  );
}
