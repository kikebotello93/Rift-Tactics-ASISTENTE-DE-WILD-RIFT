import { RiftWorkspace } from "@/components/rift-workspace";
import { statsCutoff } from "@/lib/stats-cutoff";

export default function Home() {
  return <RiftWorkspace statsDate={statsCutoff} />;
}
