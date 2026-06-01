import drImg from "@/assets/dr-ebtsam.jpeg";

export function DoctorAvatar({ size = 44, className = "" }: { size?: number; className?: string }) {
  return (
    <img
      src={drImg}
      alt="د. ابتسام قرني"
      style={{ width: size, height: size }}
      className={"rounded-full object-cover ring-2 ring-primary/30 shadow-md " + className}
    />
  );
}
