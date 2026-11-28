import { SelectionButton } from '../ui/SelectionButton.jsx';
import { TechnologyList } from '../ui/TechnologyList.jsx';

export function ProjectChip({ project, selected, onSelect }) {
  return (
    <SelectionButton
      className="software-home__project-chip"
      data-project-select
      controls="home-project-panel"
      selected={selected}
      onSelect={onSelect}
    >
      <span className="software-home__chip-title">{project.title}</span>
      <TechnologyList
        technologies={project.technologies}
        variant="inline"
        className="software-home__chip-tech"
      />
    </SelectionButton>
  );
}
