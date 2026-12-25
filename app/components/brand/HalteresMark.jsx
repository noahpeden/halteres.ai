import Image from 'next/image';

export default function HalteresMark({ className = 'w-10 h-10', title = 'Halteres' }) {
  return (
    <Image src="/icon-192.png" width={192} height={192} alt={title} className={className} />
  );
}
