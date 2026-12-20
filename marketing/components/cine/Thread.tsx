// Bölümler arası bağ: aşağı doğru çizilen ip ve bir sonraki bölümü soran tek cümle.
export default function Thread({ children }: { children: string }) {
  return (
    <div className="thread flex flex-col items-center px-5 text-center">
      <span aria-hidden="true" className="thread-line" />
      <p className="mt-5 max-w-[30ch] font-display text-[clamp(1.375rem,2.4vw,2rem)] font-bold leading-snug tracking-[-0.02em] text-espresso">
        {children}
      </p>
    </div>
  );
}
