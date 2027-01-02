// The pinned conversations on the icon rail (SidebarRail.tsx): listed, draggable onto the grid and
// removable there, as in the full sidebar (see pinned-ui.spec.ts).
import { editState, expect, publicState, test } from './fixtures';

test('the icon rail lists the pinned conversations, which can be dragged onto the grid and unpinned', async ({
  launch,
  userDataDir,
  service,
}) => {
  const first = await launch();
  const accountId = await first.sidebar
    .locator('#accounts .account')
    .first()
    .getAttribute('data-account-id');
  await first.app.close();

  editState(userDataDir, (state) => {
    Object.assign(state, {
      sidebarMode: 'icons',
      pinned: [
        {
          id: 'railpin',
          accountId,
          provider: 'claude',
          title: 'Rail chat',
          target: { kind: 'url', url: `${service.url}chat/rail` },
          pinnedAt: Date.now(),
        },
      ],
    });
  });

  const { sidebar } = await launch();
  const pin = sidebar.locator('aside .pin');
  await expect(pin).toHaveCount(1);
  await expect(pin).toHaveAttribute('title', /Rail chat/);

  // A pin can only be dropped on the grid.
  await sidebar.locator('aside .layout-toggle').click();
  const heads = sidebar.locator('.cell-head');
  await expect(heads).toHaveCount(1);
  const from = await pin.boundingBox();
  const cell = await heads.first().boundingBox();
  if (!from || !cell) throw new Error('element not visible');
  await sidebar.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await sidebar.mouse.down();
  await sidebar.mouse.move(cell.x + cell.width - 15, cell.y + cell.height / 2, { steps: 12 });
  await sidebar.mouse.up();
  await expect(heads).toHaveCount(2);

  await pin.hover();
  await pin.getByRole('button', { name: 'Unpin' }).click();
  await expect(pin).toHaveCount(0);
  await expect(heads).toHaveCount(1);
  expect((await publicState(sidebar)).pinned).toEqual([]);
});
