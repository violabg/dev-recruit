import * as m from "@/lib/prisma";
const prisma: any = (m as any).default?.default ?? (m as any).default;
async function main(){
  for (const [label, url] of [["PROD", process.env.DATABASE_URL], ["DEV", process.env.DATABASE_URL_DEV]]) {
    console.log("==", label);
  }
  const t = await prisma.pathTemplate.findMany({ include: { phases: { orderBy: { order: "asc" } } } });
  for (const x of t) console.log(JSON.stringify({ id: x.id, name: x.name, ...Object.fromEntries(Object.entries(x).filter(([k]) => !["phases","createdAt","updatedAt","description"].includes(k))), phases: x.phases.map((p: any) => `${p.order}.${p.name}(${p.type})`) }));
  const ps = await prisma.position.findMany({ where: { phases: { none: {} } }, select: { id: true, title: true, status: true, engagementType: true } });
  console.log(ps);
  process.exit(0);
}
main();
