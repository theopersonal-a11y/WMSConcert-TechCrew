import Display from "@/components/Display";

export default async function RolePage({ params }: { params: Promise<{ role: string }> }) {
  const { role } = await params;
  return <Display roleSlug={decodeURIComponent(role).toLowerCase()} />;
}
