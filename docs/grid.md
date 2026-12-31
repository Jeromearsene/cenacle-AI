# The grid

**English** · [Français](fr/grid.md)

← [Back to the README](../README.md)

In **Grid** mode every account is a cell with its own header. At first they sit side by side (in rows when they do not all fit); you then arrange them:

- **Move**: drag an account from the sidebar, or a cell header (the grip on the top row on macOS, where that row moves the window), onto the grid. The highlighted area shows where it will land:
  - on an **edge of a cell**: splits that cell (left / right: side by side, top / bottom: stacked);
  - on the **center** of a cell: swaps the two cells (or, for an account that is not in the grid, replaces the cell);
  - along the **outer border of the grid**: a new row or column spanning the whole grid.
- **Readable cells**: a cell is never smaller than 320 × 240 px. A drop that would squeeze a cell is shown as refused ("Not enough room") and does nothing; the same limit stops the resize handles.
- **Resize**: drag the handle between two cells, or focus it (Tab) and use the arrow keys. Double-click a handle, press **Equalize sizes** in the sidebar, or use View → Equalize cell sizes to share the space equally. Sizes are kept between launches, like the arrangement.
- **Remove**: ✕ in a cell header takes the account out of the grid. It stays in the sidebar (session kept) and only comes back when you drag it onto the grid: clicking it does nothing. The last cell cannot be removed.
- **Who is on screen**: in the sidebar, each account of the grid carries a small drawing of it with its own cell filled in its color. In the icon rail, where there is no room for it, those accounts have a bar in their color, and the others are dimmed, with a hollow dot.
- **Reset**: View → Reset the grid puts every account back as at the start.
- A new account is added to the grid when there is room for it.
- **Focus**: the cell that has the focus is framed in the color of its account (darker where the color would not stand out from the gaps between cells), with a tinted header, a ribbon of that color along its top edge and a bold name; the headers of the other cells step back. The usage bar, when the account has one, runs along the bottom edge of the header. The frame slides to the next cell when the focus changes. With a single cell there is no frame.

A [pinned conversation](usage.md#pinned-conversations) can be dragged onto the grid the same way as an account, from the sidebar or a cell header, and removed from it the same way too (✕ only takes it off the grid; it stays pinned). Unlike an account, it is never the active account, and it is never added to the grid on its own — only when you drag it there yourself.

Changes of layout, and of focus, glide instead of jumping (unless the system asks for reduced motion).

![Dragging an account over a cell: the cell is highlighted and offers to swap](images/grid-drag.png)

_Dragging "Claude 1" onto the center of "ChatGPT 1" offers to swap them. Page content is demo text._

## Saved layouts

Once the grid suits a task, keep it: in the sidebar, open the button under **Layout** and choose **Save the grid…**, then give it a name. A layout remembers which accounts are in the grid, where they are and how big their cells are. You can keep up to 20, for example one for work and one for comparing answers.

That button names the layout on screen, and its list shows any other in one click. When you move or resize cells, it says the layout was **modified**: **Update** writes the change into it, and choosing the layout again (**revert**) puts it back as saved. In the icon rail the same list opens from the button above the single / grid one; with the sidebar hidden, use the View menu or the shortcuts.

While saving, Cénacle suggests a shortcut (**⌘⌥1**, **⌘⌥2**… on macOS, **Ctrl+Shift+1**… on Windows and Linux), which you can change or turn down.

**⚙ Settings → Layouts** (or **Manage layouts…** in the list) holds them all; **Save the current grid** there works too. Each layout has a thumbnail, drawn with the colors of its accounts and their number in the sidebar (their initial after the ninth). **Show** puts the grid back as saved, and switches to Grid mode if needed; the layout on screen is marked **On screen**. The **⋯** menu renames a layout, replaces its content with the current grid, duplicates it or deletes it.

- A layout can have its own shortcut: **+ Add a shortcut** under its name, then press the combination (one the application already uses is refused). The saved layouts are also listed in **View → Layouts**. Both show the layout from anywhere in the app; if the window is too small for it, a message says so.
- Moving or resizing cells afterwards does not change a saved layout: use **Replace with the current grid** to keep the change.
- When the window is too small for a layout (a cell would get under 320 × 240 px), it is not applied and Settings says so.
- Deleting an account takes it out of every layout; its neighbors take its room, and a layout left with no account is removed. Deleting a layout keeps the accounts and their sessions.

The service pages are hidden while you drag, so the interface can follow the mouse; they come back when you let go. Escape cancels a drag.
