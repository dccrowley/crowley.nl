# crowley.nl

Static personal site for Don Crowley. Plain HTML, CSS and a few images. No build step.

## Social preview images: LinkedIn first

LinkedIn Featured tiles of type "Link" render whatever a page's `og:image` gives them. Everything about social previews on this site is optimised for LinkedIn before any other platform.

Rules for every page, new or edited:

- Every HTML page carries `og:image`, `og:image:width`, `og:image:height`, `og:title`, `og:description` and `twitter:image`.
- Resolution is 1200 x 630 pixels (1.91:1). Do not use 1920 x 1080 or square images for `og:image`.
- The `og:image` URL is absolute (`https://crowley.nl/...`), never relative.
- Cutouts and crops are made for the 1.91:1 frame. Faces, headlines and key text sit inside the central safe area, because LinkedIn crops the edges on mobile and in the Featured grid.
- Text on the image is large enough to read at thumbnail size (roughly 300 pixels wide).
- File size under 1 MB. JPG or PNG, not WebP, since LinkedIn's fetcher does not reliably render WebP.
- Test with the LinkedIn Post Inspector (linkedin.com/post-inspector) after any change, since LinkedIn caches previews.
- When creating a new page, do not fall back to the shared `don-crowley-card.jpg` unless the page has no better image. Page-specific previews perform better as Featured links.

Known debt: three pages still declare 1920 x 1080 for `og:image`. Fix them to 1200 x 630 when touched.
