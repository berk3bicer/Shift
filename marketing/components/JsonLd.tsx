/** Yapılandırılmış veri. Yalnız sabit site içeriği verilir, kullanıcı girdisi verilmez. */
export default function JsonLd({ data }: { data: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}
