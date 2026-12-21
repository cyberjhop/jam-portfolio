# Jam portfolio

A one-page portfolio for a developer, graphic designer and video editor. It looks like a video editing desk: a timeline with three tracks (Code, Design, Video), a preview window, and sections called Intro, Work, About and Contact.

Everything you see on the page comes from one file, `content.js`. The page is plain HTML, CSS and JavaScript. There is nothing to install and no build step.

Everything in this copy is placeholder text and placeholder media. Replace it before you publish.

## Open the site

- Double-click `index.html`. It works straight from the folder.
- Or serve the folder with any static file server (for example, `python -m http.server` in this folder, then open the address it prints).

All links in the site are relative, so the folder also works when it is placed under a sub-path of a web address.

## Files

| File | What it is for |
|---|---|
| `content.js` | All text, links, skills, projects and media. Edit this one for almost everything. |
| `index.html` | Page title, description and social preview tags (see below). |
| `assets/placeholder/` | Placeholder images and videos. Replace or overwrite them with your own files. |
| `assets/fonts/` | The fonts, self-hosted. Licence files are next to them (`OFL-*.txt`). |
| `css/` and `js/` | How the page looks and behaves. You should not need to change these to add content. |

## Edit `content.js`

The file sets one object, `window.SITE`. Keep the commas, quotes and brackets as they are. Use plain text; do not add HTML.

### `site`

| Field | What to put there |
|---|---|
| `name` | Your name as shown in the page heading. Required: the page stays blank while it is empty. |
| `projectFile` | The label in the top-left corner, for example `JAM_PLACEHOLDER.prj`. Any short label works. |
| `roles` | Exactly three roles, in this order: Code, Design, Video. Shown under your name. |
| `tagline` | One line about what you make and who for. |
| `bio` | A list of paragraphs. Each string in the list is one paragraph. |
| `portrait.src` | Path to your portrait image, for example `assets/portrait.jpg`. |
| `portrait.alt` | Short description of the portrait for screen readers. Required. |
| `email` | The address for the Contact section and the copy button, for example `you@example.com`. |

### `skills`

Three lists, one per track: `code`, `design` and `video`. Each item is one short skill or tool. They appear under About as small tags.

### `links`

The social and profile links in the Contact section. Each one is an object with a `label` (the text on the link) and a `url`. Links open in a new tab.

```js
{ label: "GitHub", url: "https://github.com/your-name" }
```

### `projects`

The work shown on the timeline. Each project is one object in the `projects` list.

| Field | What to put there |
|---|---|
| `id` | A short unique name, for example `"project-7"`. No two projects may share an id. |
| `track` | `"code"`, `"design"` or `"video"`. This sets the colour and the lane. |
| `title` | The project name. |
| `summary` | One or two sentences: the problem or brief, what you did, the result. |
| `role` | Your role on this project. |
| `tools` | A list of tools or skills used, for example `["Figma", "Premiere Pro"]`. |
| `year` | The year, for example `"2026"`. |
| `link` | Optional. `{ label: "...", url: "..." }` for a live site, a source repository or a full-length video. Leave the whole `link` line out if there is no link. |
| `media` | What plays in the preview. See the two types below. |

#### Media type: `video`

For one video clip per project:

```js
media: {
  type: "video",
  src: "assets/videos/my-project.mp4",
  poster: "assets/posters/my-project.jpg",
  captions: "assets/videos/my-project.vtt"
}
```

- `src`: the video file. MP4 with H.264 video and AAC audio. 10 MB or less. Keep previews short.
- `poster`: a still image shown before the video plays. About 960 x 540 pixels, JPEG.
- `captions`: optional. A WebVTT subtitle file (`.vtt`). Leave the line out if you have none. Browsers block caption files on pages opened straight from disk, so captions only show when the site is served (published, or run through a local server as above).

#### Media type: `images`

For a slideshow of stills (design work, code screenshots):

```js
media: {
  type: "images",
  items: [
    { src: "assets/stills/my-project-1.jpg", alt: "Poster for the spring campaign, front" },
    { src: "assets/stills/my-project-2.jpg", alt: "Poster for the spring campaign, back" }
  ]
}
```

- Each item needs an `src` and an `alt`. The `alt` text describes the picture for people who cannot see it. It is required.
- About 960 x 540 pixels, JPEG, for consistency with the videos.

### Add, remove or reorder projects

- The order in the `projects` list is the order on the timeline. Move an object up or down to move its clip.
- To add a project, copy an existing one, change every field, and give it a new `id`. Put it where you want it on the timeline.
- To remove a project, delete its whole object, including the curly brackets and the comma after it.
- Keep between 3 and 12 projects. The layout is built for that range.
- Every `id` must be different from the others.
- Use the same fields for every project. Leave out only the optional `link`.

### Media limits

- Video: MP4, H.264 video, AAC audio, 10 MB or less per file. Keep previews short. Large files slow the page down for visitors on phones.
- Posters and stills: about 960 x 540 pixels, JPEG.
- Portrait: a 4:5 crop works best (for example 800 x 1000 pixels). The page crops to 4:5.
- Captions: optional WebVTT only.
- Images need alt text. Videos do not need alt text, but a caption file helps.

## Edit `index.html` by hand

Some page tags must be written in `index.html`, not in `content.js`. Link previews (the card that appears when someone shares your link) are made by crawlers that do not run JavaScript, so they cannot read `content.js`. Edit these tags in the `<head>` of `index.html`:

- `<title>`: the page title in the browser tab and in search results.
- `<meta name="description">`: one sentence for search results.
- `og:title` and `og:description`: the title and sentence used in link previews. Keep them the same as the tags above unless you want them different.
- `og:url`: the full address of the page once it is published.
- `og:image`: the full address of the preview image. It must be an absolute address (starting with `https://`), pointing at a real image of 1200 x 630 pixels. Replace the placeholder address before you publish. Until you do, link previews will show no picture.
- `twitter:card`: leave as `summary_large_image` if you use the 1200 x 630 image.
- `theme-color`: the colour of the browser bar on phones. Leave as the dark colour unless you change the design.

Every tag that says `[Placeholder ...]` or `example.com` is a placeholder. Replace it.

## Fonts

The three fonts (Bricolage Grotesque, IBM Plex Sans and IBM Plex Mono) are stored in `assets/fonts/`. They are loaded from your own site, not from a font service, so visitors' browsers do not contact anyone else for them. All three are under the SIL Open Font License. The licence texts are in `assets/fonts/OFL-*.txt`. Keep those files with the fonts if you copy them elsewhere.

## Check before you publish

1. Open the page in a desktop browser and in a phone-sized window. Check the About and Contact sections.
2. Press the copy button and paste the address somewhere to check it.
3. Click each social link and check it goes to the right place.
4. Replace every placeholder: search the folder for `Placeholder`, `[`, `example.com` and `YYYY`.
5. Check the link preview with a preview tool after you publish, since those tools read the tags in `index.html`.
