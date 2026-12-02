import Image from "next/image";

export function BrandMark() {
  return (
    <span className="brand-mark">
      <Image className="brand-mark-image" src="/brandmark.jpg" alt="" width={64} height={64} />
    </span>
  );
}
