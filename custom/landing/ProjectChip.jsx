import { SelectionButton } from '../ui/SelectionButton.jsx';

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
      {Array.isArray(project.technologies) && project.technologies.length > 0 && (
        <span className="software-home__chip-tech">{project.technologies.join(' · ')}</span>
      )}
    </SelectionButton>
  );
}
