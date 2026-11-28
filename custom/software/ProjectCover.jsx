import { FallbackImage } from '../ui/FallbackImage.jsx';
import { personalTexts } from '../texts.it.js';

/**
 * A project's cover, or its monogram when there is no cover or it fails to load.
 * Decorative: the title is always next to it. `block` is the BEM block of the page
 * (software-card, software-project); `as` the wrapper element.
 */
export function ProjectCover({ project, block, as: Wrapper = 'div', ...imgProps }) {
  const monogram = project.title.trim().slice(0, 1).toLocaleUpperCase(personalTexts.locale) || 'S';
  return (
    <Wrapper className={`${block}__cover`} aria-hidden="true">
      <FallbackImage
        src={typeof project.cover === 'string' ? project.cover : ''}
        alt=""
        {...imgProps}
        fallback={
          <span className={`${block}__cover-fallback`} data-cover-fallback>
            {monogram}
          </span>
        }
      />
    </Wrapper>
  );
}
