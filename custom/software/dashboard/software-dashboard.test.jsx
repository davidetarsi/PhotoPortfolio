import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '/src/dashboard/App.jsx';
import { describeChange } from '/src/dashboard/features/publish/PublishBar.jsx';
import { installDialogPolyfill, makeQueryClient, Providers } from '/src/dashboard/test-utils.jsx';
import worker from '../../worker.js';
import { software } from '../data/collection.js';
import { addCategory, addProject, addBlock, updateProject } from '../data/edit.js';
import { t } from './texts.it.js';

vi.mock('/src/dashboard/lib/encoder.js', () => ({
  makeProcessDeps: async () => ({
    decode: async () => ({ bitmap: {}, width: 4, height: 3 }),
    encode: async () => new Blob(['webp'], { type: 'image/webp' }),
    extractCapturedAt: async () => null,
  }),
}));

beforeAll(installDialogPolyfill);

const PATH = '/api/admin/draft/collections/software';
const filled = () => {
  let doc = addCategory(addCategory(software.empty, 'App'), 'Bot');
  for (const title of ['PackLog', 'Frequenza', 'Il template', 'Promemoria']) doc = addProject(doc, title);
  for (const slug of ['packlog', 'frequenza', 'il-template'])
    doc = updateProject(doc, slug, { featured: true });
  doc = updateProject(doc, 'promemoria', { category: 'bot', status: 'personal' });
  return addBlock(doc, 'packlog', { id: 'b1', type: 'text', heading: 'Il problema', text: 'Le chiavi.' });
};

// The draft as the Worker keeps it: every save goes through the collection's own rules.
let stored;
let calls;
let stagingAnswer;
let hasDraft;
beforeEach(() => {
  stored = filled();
  calls = [];
  hasDraft = false;
  stagingAnswer = () => Response.json({ ok: true });
  vi.stubGlobal('fetch', async (path, { method = 'GET', body } = {}) => {
    calls.push(`${method} ${path}`);
    if (path === '/api/admin/draft')
      return Response.json({ site: { name: 'D', bio: '', hero: null }, albums: [], hasDraft: false });
    if (path === '/api/admin/draft/status')
      return Response.json({ hasDraft, publishing: false, changes: [] });
    if (path === PATH && method === 'PUT') {
      const doc = JSON.parse(body);
      const check = software.validate(doc);
      if (!check.ok) return Response.json({ error: check.error }, { status: 400 });
      stored = doc;
      return Response.json({ ok: true });
    }
    if (path === PATH) return stored ? Response.json(stored) : Response.json({}, { status: 500 });
    if (path.startsWith('/api/admin/staging/collections/software/')) return stagingAnswer(method);
    return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
  });
});

function open(path) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <Providers client={makeQueryClient()}>
      <RouterProvider router={router} />
    </Providers>,
  );
  return router;
}
const project = slug => stored.projects.find(item => item.slug === slug);
const saved = check => waitFor(check, { timeout: 3000 });
const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const png = name => new File(['x'], name, { type: 'image/png' });

describe('Progetti', () => {
  it('previews the draft on the page of the projects', async () => {
    hasDraft = true;
    open('/software');
    const [preview] = await screen.findAllByRole('link', { name: 'Anteprima' });
    expect(preview.getAttribute('href')).toBe('/software?preview=1');
  });

  it('lists the projects with star, category and state, and puts them in order', async () => {
    open('/software');
    const list = await screen.findByRole('list', { name: t.projects });
    const rows = () => [...list.querySelectorAll('.swd-row__title')].map(e => e.textContent);
    expect(rows()).toEqual(['PackLog', 'Frequenza', 'Il template', 'Promemoria']);
    expect(within(list).getAllByText(t.list.featured)).toHaveLength(3);
    expect(within(list).getByText('Bot · uso personale')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: t.moveUp('Frequenza') }));
    await waitFor(() => expect(rows()[0]).toBe('Frequenza'));
    await saved(() => expect(stored.projects[0].slug).toBe('frequenza'));
  });

  it('creates a project and opens it; refuses a name already used', async () => {
    const router = open('/software');
    fireEvent.click(await screen.findByRole('button', { name: t.list.create }));
    const dialog = screen.getByRole('dialog', { name: t.list.create });
    const name = value =>
      fireEvent.change(within(dialog).getByLabelText(t.list.title), { target: { value } });
    const submit = () => fireEvent.click(within(dialog).getByRole('button', { name: t.list.createConfirm }));
    name('packlog');
    submit();
    expect(within(dialog).getByRole('alert').textContent).toBe(t.list.problems.taken);
    name('Flutter Starter');
    submit();
    await waitFor(() => expect(router.state.location.pathname).toBe('/software/project/flutter-starter'));
    await saved(() => expect(project('flutter-starter')).toBeTruthy());
  });

  it('shows the error and nothing to edit when the projects cannot be read', async () => {
    stored = null;
    open('/software');
    expect(await screen.findByText(t.loadError)).toBeTruthy();
    expect(screen.queryByRole('button', { name: t.list.create })).toBeNull();
  });
});

describe('Progetto', () => {
  it('saves its fields; what cannot be saved stays on screen with the reason', async () => {
    open('/software/project/packlog');
    await screen.findByLabelText(t.project.summary);
    type(t.project.summary, 'Le tue cose tra case e viaggi.');
    type(t.project.category, 'app');
    type(t.project.technologies, 'Flutter, Supabase,');
    type(t.project.links.repository, 'https://github.com/davidetarsi/PackLog');
    type(t.project.links.store, 'play.google.com');
    expect(screen.getByRole('alert').textContent).toBe(t.project.linkProblem);
    await saved(() =>
      expect(project('packlog')).toMatchObject({
        summary: 'Le tue cose tra case e viaggi.',
        category: 'app',
        technologies: ['Flutter', 'Supabase'],
        links: { repository: 'https://github.com/davidetarsi/PackLog', store: null },
      }),
    );
    type(t.project.summary, 'x'.repeat(81));
    expect(screen.getByLabelText(t.project.summary).value).toHaveLength(81);
    expect(screen.getByLabelText(t.project.summary).getAttribute('aria-invalid')).toBe('true');
  });

  it('gives an emptied title back on leaving the field', async () => {
    open('/software/project/packlog');
    const title = await screen.findByLabelText(t.project.title);
    title.focus();
    type(t.project.title, '');
    expect(screen.getByText(t.required)).toBeTruthy();
    act(() => title.blur());
    await waitFor(() => expect(title.value).toBe('PackLog'));
  });

  it('refuses a fourth featured project and says why', async () => {
    open('/software/project/promemoria');
    const box = await screen.findByRole('checkbox', { name: t.project.featured });
    expect(box.disabled).toBe(true);
    expect(screen.getByText(t.project.featuredFull)).toBeTruthy();
  });

  it('adds, moves and deletes blocks, asking before losing a text', async () => {
    open('/software/project/packlog');
    fireEvent.click(await screen.findByRole('button', { name: t.project.addText }));
    await screen.findByLabelText(t.project.textLabel(2));
    type(t.project.textLabel(2), 'Secondo.');
    fireEvent.click(screen.getByRole('button', { name: t.moveUp(t.project.blockName(2)) }));
    await saved(() => expect(project('packlog').blocks.map(b => b.text)).toEqual(['Secondo.', 'Le chiavi.']));
    fireEvent.click(screen.getByRole('button', { name: t.project.deleteBlock(1) }));
    const dialog = screen.getByRole('alertdialog', { name: t.project.deleteBlockTitle });
    expect(project('packlog').blocks).toHaveLength(2);
    fireEvent.click(within(dialog).getByRole('button', { name: t.project.delete }));
    await saved(() => expect(project('packlog').blocks.map(b => b.text)).toEqual(['Le chiavi.']));
  });

  it('adds photos in order, and replaces one keeping its place and caption', async () => {
    open('/software/project/packlog');
    fireEvent.change(await screen.findByLabelText(t.project.addPhoto), {
      target: { files: [png('Home.png'), png('Lista.png')] },
    });
    await saved(() => expect(project('packlog').blocks).toHaveLength(3));
    const [, home, list] = project('packlog').blocks;
    expect([home.name, list.name]).toEqual([
      expect.stringMatching(/^home-.{6}\.webp$/),
      expect.stringMatching(/^lista-.{6}\.webp$/),
    ]);
    fireEvent.change(screen.getAllByLabelText(t.project.caption)[0], { target: { value: 'La home' } });
    fireEvent.change(screen.getByLabelText(t.project.replaceLabel(2)), {
      target: { files: [png('Nuova.png')] },
    });
    await saved(() => expect(project('packlog').blocks[1].name).toMatch(/^nuova-/));
    expect(project('packlog').blocks[1]).toMatchObject({ id: home.id, caption: 'La home' });
    expect(calls).toContain(`DELETE /api/admin/staging/collections/software/packlog/${home.name}`);
  });

  it('keeps the old photo when its replacement fails, and says why', async () => {
    stored = addBlock(stored, 'packlog', {
      id: 'f',
      type: 'photo',
      name: 'a.webp',
      width: 4,
      height: 3,
      caption: '',
    });
    stagingAnswer = () => Response.json({ error: 'TOO_LARGE' }, { status: 413 });
    open('/software/project/packlog');
    fireEvent.change(await screen.findByLabelText(t.project.replaceLabel(2)), {
      target: { files: [png('Grande.png')] },
    });
    expect((await screen.findByRole('alert')).textContent).toContain('Grande.png');
    expect(project('packlog').blocks[1].name).toBe('a.webp');
    expect(calls.some(call => call.startsWith('DELETE'))).toBe(false);
  });

  it('is deleted after asking, and the list takes its place', async () => {
    const router = open('/software/project/packlog');
    fireEvent.click(await screen.findByRole('button', { name: t.project.deleteProject }));
    const dialog = screen.getByRole('alertdialog', { name: t.project.deleteTitle('PackLog') });
    fireEvent.click(within(dialog).getByRole('button', { name: t.project.delete }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/software'));
    await saved(() => expect(project('packlog')).toBeUndefined());
  });

  it('says when the project is no longer there', async () => {
    open('/software/project/categories');
    expect(await screen.findByText(t.project.notFound)).toBeTruthy();
  });
});

describe('Categorie', () => {
  it('creates, renames and deletes; the projects of a deleted one stay', async () => {
    open('/software/categories');
    fireEvent.click(await screen.findByRole('button', { name: t.category.create }));
    type(t.category.title, 'Template');
    fireEvent.click(screen.getByRole('button', { name: t.save }));
    fireEvent.click(await screen.findByRole('button', { name: /^Bot/ }));
    type(t.category.title, 'Bot Telegram');
    fireEvent.click(screen.getByRole('button', { name: t.save }));
    await saved(() =>
      expect(stored.categories.map(c => c.title)).toEqual(['App', 'Bot Telegram', 'Template']),
    );
    expect(project('promemoria').category).toBe('bot');
    fireEvent.click(screen.getByRole('button', { name: /^Bot Telegram/ }));
    fireEvent.click(screen.getByRole('button', { name: t.category.delete }));
    const dialog = screen.getByRole('alertdialog');
    expect(dialog.textContent).toContain('1 progetto resta senza categoria');
    fireEvent.click(within(dialog).getByRole('button', { name: t.category.delete }));
    await saved(() => expect(project('promemoria').category).toBeNull());
  });
});

describe('the rest of the dashboard', () => {
  it('edits the line under the name from Site', async () => {
    open('/site');
    await screen.findByLabelText(t.site.tagline);
    type(t.site.tagline, 'Sviluppatore · app Flutter.');
    await saved(() => expect(stored.tagline).toBe('Sviluppatore · app Flutter.'));
  });

  it('has words for every change the collection can list', () => {
    const two = filled();
    const next = {
      tagline: 'x',
      categories: [
        { slug: 'n', title: 'N' },
        { ...two.categories[1], title: 'Z' },
      ],
      projects: [
        { ...two.projects[2], title: 'T' },
        two.projects[1],
        { ...two.projects[0], slug: 'nuovo' },
      ].map(item => ({ ...item, category: null })),
    };
    const lines = software
      .diff(two, next)
      .map(change => describeChange({ ...change, collection: 'software' }));
    expect(lines).toContain('Progetto nuovo: PackLog');
    for (const line of lines) expect(line).not.toMatch(/undefined|Modificato: /);
  });

  it('is served by the Worker this site deploys', async () => {
    const env = { BUCKET: { get: async () => null } };
    const get = path => worker.fetch(new Request(`https://davidetarsi.com${path}`), env);
    expect((await get('/api/data/collections/software')).status).toBe(404);
    expect((await get('/api/admin/draft/collections/software')).status).toBe(401);
  });
});
