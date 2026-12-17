import { Home } from "@/components/Home";
import { SkillsProjectsConnected } from "@/components/web/SkillsProjectsConnected";
import { getSelectedProjects } from "@/lib/projects/s3";

export const revalidate = 60;

export default async function Page() {
  const projects = await getSelectedProjects();

  return (
    <Home>
      <SkillsProjectsConnected projects={projects} />
    </Home>
  );
}
