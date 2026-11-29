# Dashboard: the album pages speak for themselves

Short design, from the UX review of 29/11/2026, approved by Davide ("parti pure").

## Why

The album pages used words and extra steps where common conventions already say it: a
button plus a sentence for drag and drop, two text buttons under every photo, a "Reorder"
mode before dragging, three lines of labels on each album card, a sentence under
"Featured".

## What

1. **Upload.** A wide dashed zone with an upload icon: "Drag photos here or *browse*". The
   whole zone opens the file picker. Formats in small print ("JPG, PNG or WebP"); the
   compression detail goes. Files can be dropped anywhere on the album page: a full-page
   layer says "Drop the photos to upload them". An empty album shows a taller zone instead
   of the empty message.
2. **Photo actions.** Cover (star) and delete (bin) are small icon buttons on the photo's
   corner, not a row of text buttons under it. On a mouse they appear on hover and on
   keyboard focus; on a touch screen they are always there, small. Delete is no longer red
   until pointed at. The "Cover" tag stays.
3. **Reorder.** With a mouse, albums and photos are always draggable: no mode. The arrows
   stay for the keyboard, on hover and focus. On a touch screen, where the browser cannot
   drag, "Reorder" stays: it shows the arrows, as the photo apps of phones do.
4. **Album card.** "Featured" becomes a star on the cover's corner (its name kept for
   screen readers); category and number of photos share one line.
5. **Featured.** "Featured · 3 of 5" next to the box replaces the explanatory sentence.

No change to data, API or saving.
