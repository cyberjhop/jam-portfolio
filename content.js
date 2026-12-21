/*
  All site content lives here. Edit this file only; no other code changes are needed.
  Array order is timeline order. See README.md for every field.
  Everything below is a PLACEHOLDER.
*/
window.SITE = {
  site: {
    name: "Jam [Surname]",
    projectFile: "JAM_PLACEHOLDER.prj",
    roles: ["Developer", "Graphic designer", "Video editor"],
    tagline: "[One-line tagline: what you make and who you make it for.]",
    bio: [
      "[Placeholder bio, paragraph 1. Say what you do, in plain words, in two or three sentences.]",
      "[Placeholder bio, paragraph 2. Say how you work and what kind of projects you want next.]"
    ],
    portrait: { src: "assets/placeholder/portrait.jpg", alt: "Placeholder portrait" },
    email: "name@example.com"
  },

  skills: {
    code: ["[Skill 1]", "[Skill 2]", "[Skill 3]", "[Tool 1]"],
    design: ["[Skill 1]", "[Skill 2]", "[Tool 1]", "[Tool 2]"],
    video: ["[Skill 1]", "[Skill 2]", "[Tool 1]", "[Tool 2]"]
  },

  links: [
    { label: "[Social 1]", url: "https://example.com" },
    { label: "[Social 2]", url: "https://example.com" },
    { label: "[Social 3]", url: "https://example.com" }
  ],

  projects: [
    {
      id: "project-1",
      track: "code",
      title: "Placeholder project 1",
      summary: "[One or two sentences: the problem, what you built, the result.]",
      role: "[Your role]",
      tools: ["[Tool 1]", "[Tool 2]"],
      year: "YYYY",
      link: { label: "View live site", url: "https://example.com" },
      media: {
        type: "images",
        items: [
          { src: "assets/placeholder/p1-1.jpg", alt: "Placeholder screenshot 1 of 2" },
          { src: "assets/placeholder/p1-2.jpg", alt: "Placeholder screenshot 2 of 2" }
        ]
      }
    },
    {
      id: "project-2",
      track: "design",
      title: "Placeholder project 2",
      summary: "[One or two sentences: the brief, the idea, where it was used.]",
      role: "[Your role]",
      tools: ["[Tool 1]", "[Tool 2]"],
      year: "YYYY",
      media: {
        type: "images",
        items: [
          { src: "assets/placeholder/p2-1.jpg", alt: "Placeholder design still 1 of 3" },
          { src: "assets/placeholder/p2-2.jpg", alt: "Placeholder design still 2 of 3, portrait format" },
          { src: "assets/placeholder/p2-3.jpg", alt: "Placeholder design still 3 of 3" }
        ]
      }
    },
    {
      id: "project-3",
      track: "video",
      title: "Placeholder project 3",
      summary: "[One or two sentences: the story, the edit, where it ran.]",
      role: "[Your role]",
      tools: ["[Tool 1]", "[Tool 2]"],
      year: "YYYY",
      link: { label: "Watch full version", url: "https://example.com" },
      media: {
        type: "video",
        src: "assets/placeholder/p3.mp4",
        poster: "assets/placeholder/p3-poster.jpg",
        captions: "assets/placeholder/p3.vtt"
      }
    },
    {
      id: "project-4",
      track: "code",
      title: "Placeholder project 4",
      summary: "[One or two sentences. This one uses a short screen recording as video.]",
      role: "[Your role]",
      tools: ["[Tool 1]", "[Tool 2]"],
      year: "YYYY",
      link: { label: "View source", url: "https://example.com" },
      media: {
        type: "video",
        src: "assets/placeholder/p4.mp4",
        poster: "assets/placeholder/p4-poster.jpg"
      }
    },
    {
      id: "project-5",
      track: "design",
      title: "Placeholder project 5",
      summary: "[One or two sentences: the brief, the idea, where it was used.]",
      role: "[Your role]",
      tools: ["[Tool 1]", "[Tool 2]"],
      year: "YYYY",
      media: {
        type: "images",
        items: [
          { src: "assets/placeholder/p5-1.jpg", alt: "Placeholder design still 1 of 2" },
          { src: "assets/placeholder/p5-2.jpg", alt: "Placeholder design still 2 of 2" }
        ]
      }
    },
    {
      id: "project-6",
      track: "video",
      title: "Placeholder project 6",
      summary: "[One or two sentences: the story, the edit, where it ran.]",
      role: "[Your role]",
      tools: ["[Tool 1]", "[Tool 2]"],
      year: "YYYY",
      media: {
        type: "video",
        src: "assets/placeholder/p6.mp4",
        poster: "assets/placeholder/p6-poster.jpg"
      }
    }
  ]
};
