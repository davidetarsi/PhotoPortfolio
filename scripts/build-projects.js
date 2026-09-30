import { loadProjects, writeProjectArtifacts } from '../custom/software/project-content.js';

async function main() {
  try {
    const projects = await loadProjects('content/projects');
    await writeProjectArtifacts(projects, 'public/generated/software');
    console.log(`Built ${projects.length} project${projects.length === 1 ? '' : 's'} in public/generated/software.`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

await main();
