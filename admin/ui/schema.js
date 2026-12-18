/*
 * What the admin panel can edit. Each section becomes a page in the sidebar.
 * Field keys are paths into data/content.json ("hero.kicker").
 * Inside a list, item field keys are relative to the item.
 *
 * Field types: text, textarea, rich, url, image, number, color, toggle,
 *              select, strings (list of short texts), list (list of objects), heading
 */
const SOCIAL_ICONS = ['github', 'instagram', 'linkedin', 'email', 'whatsapp', 'x', 'facebook', 'youtube', 'behance', 'link'];
const CHIP_ICONS = ['code', 'phone', 'desktop', 'star', 'heart', 'link'];
const RICH_HINT = 'Wrap words in **double stars** for bold. Press Enter for a new line.';

window.SCHEMA = [
  {
    id: 'site', title: 'Site & SEO', anchor: 'top', icon: '⚙',
    desc: 'Browser tab title, Google and social-media previews, logo and top menu.',
    fields: [
      { type: 'heading', label: 'Search & sharing' },
      { key: 'site.title', type: 'text', label: 'Page title', hint: 'Shown in the browser tab and on Google.' },
      { key: 'site.description', type: 'textarea', label: 'Description', hint: 'One or two sentences for Google results (about 150 characters).', max: 300 },
      { key: 'site.ogDescription', type: 'textarea', label: 'Social share text', hint: 'Used when the link is shared on LinkedIn, WhatsApp, etc. Leave empty to reuse the description.' },
      { key: 'site.url', type: 'url', label: 'Website address', hint: 'Full address where the site lives, e.g. https://yourname.github.io/' },
      { key: 'site.ogImage', type: 'image', label: 'Share image', hint: 'Picture shown when the link is shared.' },
      { key: 'site.themeColor', type: 'color', label: 'Browser bar color (phones)' },
      { key: 'site.lang', type: 'select', label: 'Page language', options: ['en', 'fr', 'ar'] },
      { type: 'heading', label: 'Header' },
      { key: 'site.logo', type: 'text', label: 'Logo text' },
      { key: 'site.ctaLabel', type: 'text', label: 'Header button text', hint: 'Leave empty to hide the button.' },
      { key: 'site.ctaHref', type: 'url', label: 'Header button link' },
      {
        key: 'site.nav', type: 'list', label: 'Menu links', itemLabel: 'label', addLabel: 'Add menu link',
        hint: 'Links to hidden sections are removed automatically. Section anchors: #about, #build, #work, #highlights, #collab, #message, #contact',
        fields: [
          { key: 'label', type: 'text', label: 'Text' },
          { key: 'href', type: 'url', label: 'Link' },
        ],
        blank: { label: 'New link', href: '#' },
      },
    ],
  },
  {
    id: 'social', title: 'Social links', anchor: 'contact', icon: '@',
    desc: 'Your profiles. Choose where each one appears: under the hero, in the contact box, or both.',
    fields: [
      {
        key: 'social', type: 'list', label: 'Profiles', itemLabel: 'name', addLabel: 'Add a profile',
        fields: [
          { key: 'name', type: 'text', label: 'Name', hint: 'e.g. GitHub (used for screen readers)' },
          { key: 'icon', type: 'select', label: 'Icon', options: SOCIAL_ICONS },
          { key: 'url', type: 'url', label: 'Link', hint: 'For email use mailto:you@example.com' },
          { key: 'handle', type: 'text', label: 'Text shown in the contact box', hint: 'e.g. @soulaf.space' },
          { key: 'inHero', type: 'toggle', label: 'Show under the hero' },
          { key: 'inContact', type: 'toggle', label: 'Show in the contact box' },
        ],
        blank: { name: 'New profile', icon: 'link', url: 'https://', handle: '', inHero: true, inContact: true },
      },
    ],
  },
  {
    id: 'hero', title: 'Hero (top)', anchor: 'top', icon: '★',
    desc: 'The first thing visitors see.',
    fields: [
      { key: 'hero.kicker', type: 'text', label: 'Small line above the title' },
      { key: 'hero.heading', type: 'rich', label: 'Big title', hint: RICH_HINT, rows: 3 },
      { key: 'hero.lead', type: 'rich', label: 'Intro text', hint: RICH_HINT },
      { key: 'hero.primaryLabel', type: 'text', label: 'Main button text', half: true },
      { key: 'hero.primaryHref', type: 'url', label: 'Main button link', half: true },
      { key: 'hero.secondaryLabel', type: 'text', label: 'Second button text', half: true },
      { key: 'hero.secondaryHref', type: 'url', label: 'Second button link', half: true },
      { key: 'hero.image', type: 'image', label: 'Portrait', hint: 'Best as a PNG cut-out with a transparent background.' },
      { key: 'hero.imageAlt', type: 'text', label: 'Portrait description', hint: 'For screen readers and Google.' },
      {
        key: 'hero.chips', type: 'list', label: 'Floating badges', itemLabel: 'label', max: 3, addLabel: 'Add badge',
        hint: 'Up to 3 badges around the portrait.',
        fields: [
          { key: 'icon', type: 'select', label: 'Icon', options: CHIP_ICONS, half: true },
          { key: 'label', type: 'text', label: 'Text', half: true },
        ],
        blank: { icon: 'star', label: 'New badge' },
      },
    ],
  },
  {
    id: 'about', title: 'About me', anchor: 'about', icon: '☺', visibleKey: 'about.visible',
    fields: [
      { key: 'about.kicker', type: 'text', label: 'Small line above the title' },
      { key: 'about.heading', type: 'rich', label: 'Title', hint: RICH_HINT, rows: 2 },
      { key: 'about.paragraphs', type: 'strings', label: 'Paragraphs', multiline: true, hint: RICH_HINT, addLabel: 'Add paragraph' },
      { key: 'about.sign', type: 'text', label: 'Closing line (handwritten style)' },
      { key: 'about.image', type: 'image', label: 'Photo in the frame' },
      { key: 'about.imageAlt', type: 'text', label: 'Photo description' },
      { type: 'heading', label: 'Education' },
      { key: 'about.educationTitle', type: 'text', label: 'Column title' },
      {
        key: 'about.education', type: 'list', label: 'Degrees', itemLabel: 'title', addLabel: 'Add degree',
        fields: [
          { key: 'status', type: 'text', label: 'Status / year', hint: 'e.g. In progress, 2024', half: true },
          { key: 'title', type: 'text', label: 'Degree', half: true },
        ],
        blank: { status: '', title: 'New degree' },
      },
      { type: 'heading', label: 'Skills' },
      { key: 'about.skillsTitle', type: 'text', label: 'Column title' },
      {
        key: 'about.skills', type: 'list', label: 'Skills', itemLabel: 'title', addLabel: 'Add skill',
        fields: [
          { key: 'title', type: 'text', label: 'Skill', half: true },
          { key: 'detail', type: 'text', label: 'Details', hint: 'e.g. React, Node.js', half: true },
        ],
        blank: { title: 'New skill', detail: '' },
      },
      { type: 'heading', label: 'Tools' },
      { key: 'about.toolsTitle', type: 'text', label: 'Column title' },
      { key: 'about.tools', type: 'strings', label: 'Tools', inline: true, addLabel: 'Add tool' },
    ],
  },
  {
    id: 'build', title: 'What I build', anchor: 'build', icon: '▦', visibleKey: 'build.visible',
    fields: [
      { key: 'build.title', type: 'text', label: 'Section title' },
      { key: 'build.image', type: 'image', label: 'Center photo', hint: 'PNG cut-out with a transparent background works best.' },
      { key: 'build.imageAlt', type: 'text', label: 'Photo description' },
      {
        key: 'build.cards', type: 'list', label: 'Cards', itemLabel: 'title', addLabel: 'Add card',
        hint: 'The first half goes to the left of the photo, the rest to the right.',
        fields: [
          { key: 'title', type: 'text', label: 'Title' },
          { key: 'text', type: 'textarea', label: 'Text', rows: 2 },
        ],
        blank: { title: 'New card', text: '' },
      },
    ],
  },
  {
    id: 'projects', title: 'Projects', anchor: 'work', icon: '◧', visibleKey: 'projects.visible',
    fields: [
      { key: 'projects.kicker', type: 'text', label: 'Small line above the title' },
      { key: 'projects.title', type: 'text', label: 'Section title' },
      { key: 'projects.intro', type: 'textarea', label: 'Intro text' },
      { type: 'heading', label: 'Featured project', visibleKey: 'projects.featured.visible' },
      { key: 'projects.featured.label', type: 'text', label: 'Label', hint: 'e.g. Project 01', half: true },
      { key: 'projects.featured.name', type: 'text', label: 'Name', half: true },
      { key: 'projects.featured.nameAr', type: 'text', label: 'Name in Arabic (optional)', dir: 'rtl' },
      { key: 'projects.featured.description', type: 'rich', label: 'Description', hint: RICH_HINT },
      { key: 'projects.featured.bullets', type: 'strings', label: 'Key points', hint: RICH_HINT, addLabel: 'Add point' },
      { key: 'projects.featured.linkLabel', type: 'text', label: 'Button text', half: true },
      { key: 'projects.featured.linkUrl', type: 'url', label: 'Button link', half: true },
      { key: 'projects.featured.image1', type: 'image', label: 'Image 1 (desktop, 4:3)' },
      { key: 'projects.featured.image1Alt', type: 'text', label: 'Image 1 description' },
      { key: 'projects.featured.image2', type: 'image', label: 'Image 2 (phone, 9:16)' },
      { key: 'projects.featured.image2Alt', type: 'text', label: 'Image 2 description' },
      { key: 'projects.featured.image3', type: 'image', label: 'Image 3 (web, 16:10)' },
      { key: 'projects.featured.image3Alt', type: 'text', label: 'Image 3 description' },
      { key: 'projects.featured.note', type: 'text', label: 'Note under the images' },
      { key: 'projects.featured.details', type: 'textarea', label: '"See details": more about the project (optional)', rows: 5, hint: 'Leave an empty line between paragraphs.' },
      {
        key: 'projects.featured.gallery', type: 'list', label: '"See details": more images', itemLabel: 'caption', addLabel: 'Add image',
        hint: 'Shown in the carousel after images 1 to 3.',
        fields: [
          { key: 'image', type: 'image', label: 'Image' },
          { key: 'caption', type: 'text', label: 'Caption' },
        ],
        blank: { image: '', caption: '' },
      },
      {
        key: 'projects.featured.videos', type: 'list', label: '"See details": videos', itemLabel: 'caption', addLabel: 'Add video',
        hint: 'Up to 6. A YouTube or Vimeo link, or upload an MP4 (up to 40 MB), with a title such as "Desktop app" or "Mobile app".',
        fields: [
          { key: 'video', type: 'video', label: 'Video' },
          { key: 'caption', type: 'text', label: 'Title' },
        ],
        blank: { video: '', caption: '' },
      },
      { key: 'projects.detailsLabel', type: 'text', label: 'Text of the "See details" buttons', hint: 'Leave empty for "See details".' },
      { type: 'heading', label: 'Filter buttons' },
      {
        key: 'projects.filters', type: 'list', label: 'Filters', itemLabel: 'label', addLabel: 'Add filter',
        hint: 'A filter shows projects that have any of its categories. Use "all" for the first button.',
        fields: [
          { key: 'label', type: 'text', label: 'Button text', half: true },
          { key: 'categories', type: 'text', label: 'Categories (space separated)', hint: 'e.g. desktop mobile', half: true },
        ],
        blank: { label: 'New filter', categories: '' },
      },
      { type: 'heading', label: 'Project cards' },
      {
        key: 'projects.items', type: 'projects', label: 'Projects', addLabel: 'Add project',
        hint: 'Adding, editing, hiding, moving or deleting a project is saved on the site right away. Numbers (02, 03…) follow this order.',
        fields: [
          { key: 'visible', type: 'toggle', label: 'Show on the site' },
          { key: 'title', type: 'text', label: 'Title' },
          { key: 'description', type: 'rich', label: 'Description', hint: RICH_HINT },
          { key: 'tags', type: 'text', label: 'Technologies', hint: 'e.g. React · Node.js · SQLite' },
          { key: 'categories', type: 'text', label: 'Categories (space separated)', hint: 'Used by the filters: web, desktop, mobile, backend, python…' },
          { key: 'image', type: 'image', label: 'Screenshot (optional, 4:3)', hint: 'Without a screenshot the card shows the initials below.' },
          { key: 'initials', type: 'text', label: 'Initials on the cover', hint: 'Leave empty to use the title.', half: true, max: 3 },
          { key: 'codeUrl', type: 'url', label: 'Code link (GitHub)', half: true },
          { key: 'liveUrl', type: 'url', label: 'Live demo link', half: true },
          { key: 'privateNote', type: 'text', label: 'Text when there is no link', hint: 'e.g. 🔒 Private repo', half: true },
          { type: 'heading', label: '"See details" window' },
          { key: 'details', type: 'textarea', label: 'More about the project (optional)', rows: 5, hint: 'Shown under the description in the details window. Leave an empty line between paragraphs. **word** makes it bold.' },
          {
            key: 'gallery', type: 'list', label: 'Gallery', itemLabel: 'caption', addLabel: 'Add image',
            hint: 'Shown in the carousel after the screenshot above. Visitors can open each image full screen.',
            fields: [
              { key: 'image', type: 'image', label: 'Image' },
              { key: 'caption', type: 'text', label: 'Caption', hint: 'e.g. Dashboard, Sign-in page…' },
            ],
            blank: { image: '', caption: '' },
          },
          {
            key: 'videos', type: 'list', label: 'Videos', itemLabel: 'caption', addLabel: 'Add video',
            hint: 'Up to 6. Each one: a YouTube or Vimeo link, or upload an MP4 (up to 40 MB), and a title such as "Desktop app" or "Mobile app".',
            fields: [
              { key: 'video', type: 'video', label: 'Video' },
              { key: 'caption', type: 'text', label: 'Title', hint: 'Shown above the video. Leave empty for "Video demo".' },
            ],
            blank: { video: '', caption: '' },
          },
        ],
        blank: { visible: true, title: 'New project', description: '', tags: '', categories: 'web', initials: '', image: '', codeUrl: '', liveUrl: '', privateNote: '', details: '', gallery: [], videos: [] },
      },
      { type: 'heading', label: 'Button under the projects' },
      { key: 'projects.moreLabel', type: 'text', label: 'Text', half: true },
      { key: 'projects.moreUrl', type: 'url', label: 'Link', hint: 'Leave empty to hide.', half: true },
    ],
  },
  {
    id: 'highlights', title: 'GitHub highlights', anchor: 'highlights', icon: '▤', visibleKey: 'highlights.visible',
    fields: [
      { key: 'highlights.title', type: 'text', label: 'Section title' },
      {
        key: 'highlights.stats', type: 'list', label: 'Numbers', itemLabel: 'label', addLabel: 'Add number',
        fields: [
          { key: 'label', type: 'text', label: 'Label', half: true },
          { key: 'value', type: 'number', label: 'Number', half: true },
          { key: 'caption', type: 'text', label: 'Caption' },
        ],
        blank: { label: 'New', value: 0, caption: '' },
      },
      { key: 'highlights.languagesTitle', type: 'text', label: 'Languages box title' },
      {
        key: 'highlights.languages', type: 'list', label: 'Languages', itemLabel: 'name', addLabel: 'Add language',
        hint: 'Percentages should add up to about 100.',
        fields: [
          { key: 'name', type: 'text', label: 'Language', third: true },
          { key: 'percent', type: 'number', label: 'Percent', third: true },
          { key: 'color', type: 'color', label: 'Color', third: true },
        ],
        blank: { name: 'New', percent: 0, color: '#8e3a3a' },
      },
      { key: 'highlights.linkLabel', type: 'text', label: 'Link text', half: true },
      { key: 'highlights.linkUrl', type: 'url', label: 'Link', half: true },
    ],
  },
  {
    id: 'collab', title: 'Collaborate', anchor: 'collab', icon: '♥', visibleKey: 'collab.visible',
    fields: [
      { key: 'collab.kicker', type: 'text', label: 'Small line above the title' },
      { key: 'collab.title', type: 'text', label: 'Title' },
      { key: 'collab.text', type: 'textarea', label: 'Text' },
      {
        key: 'collab.packs', type: 'list', label: 'Offers', itemLabel: 'title', addLabel: 'Add offer',
        fields: [
          { key: 'label', type: 'text', label: 'Label', hint: 'e.g. Collab 01', half: true },
          { key: 'title', type: 'text', label: 'Title', half: true },
          { key: 'text', type: 'textarea', label: 'Text', rows: 2 },
          { key: 'bullets', type: 'strings', label: 'Points', addLabel: 'Add point' },
          { key: 'highlight', type: 'toggle', label: 'Highlight this card (maroon)' },
        ],
        blank: { label: 'Collab', title: 'New offer', text: '', bullets: [], highlight: false },
      },
      { key: 'collab.steps', type: 'strings', label: 'Steps (numbered)', addLabel: 'Add step' },
    ],
  },
  {
    id: 'messages', title: 'Message form', anchor: 'message', icon: '✎', visibleKey: 'messages.visible',
    desc: 'The form visitors use to send you a collaboration request. Messages you receive are under Manage → Messages.',
    fields: [
      { key: 'messages.kicker', type: 'text', label: 'Small line above the title' },
      { key: 'messages.title', type: 'rich', label: 'Title', hint: RICH_HINT, rows: 2 },
      { key: 'messages.text', type: 'rich', label: 'Text', hint: RICH_HINT },
      { type: 'heading', label: 'Form fields' },
      { key: 'messages.nameLabel', type: 'text', label: 'Name field label', half: true },
      { key: 'messages.emailLabel', type: 'text', label: 'Email field label', half: true },
      { key: 'messages.typeLabel', type: 'text', label: 'Collaboration type label' },
      { key: 'messages.types', type: 'strings', label: 'Collaboration types (dropdown choices)', hint: 'Leave the list empty to hide the dropdown.', addLabel: 'Add type' },
      { key: 'messages.messageLabel', type: 'text', label: 'Message field label', half: true },
      { key: 'messages.messagePlaceholder', type: 'text', label: 'Message field example text', half: true },
      { key: 'messages.buttonLabel', type: 'text', label: 'Send button text' },
      { key: 'messages.successText', type: 'text', label: 'Text after a message is sent' },
      { key: 'messages.errorText', type: 'text', label: 'Text when sending fails' },
      { type: 'heading', label: 'Where messages go' },
      {
        key: 'messages.endpoint', type: 'url', label: 'Server address (advanced)',
        hint: 'Where the form sends messages. On GitHub Pages use FormSubmit to get them by email: https://formsubmit.co/ajax/YOUR-CODE (the code is in FormSubmit\'s activation email). Leave empty to receive them in the Messages inbox here, only while this admin server also serves the site.',
      },
    ],
  },
  {
    id: 'contact', title: 'Contact', anchor: 'contact', icon: '✉', visibleKey: 'contact.visible',
    desc: 'The profiles listed in the box come from "Social links".',
    fields: [
      { key: 'contact.kicker', type: 'text', label: 'Small line above the title' },
      { key: 'contact.title', type: 'text', label: 'Title' },
      { key: 'contact.text', type: 'textarea', label: 'Text' },
      {
        key: 'contact.buttons', type: 'list', label: 'Buttons', itemLabel: 'label', addLabel: 'Add button',
        fields: [
          { key: 'label', type: 'text', label: 'Text', half: true },
          { key: 'url', type: 'url', label: 'Link', half: true },
          { key: 'style', type: 'select', label: 'Style', options: ['cream', 'ghost'] },
        ],
        blank: { label: 'New button', url: 'https://', style: 'ghost' },
      },
      { key: 'contact.location', type: 'text', label: 'Location', hint: 'Leave empty to hide.' },
    ],
  },
  {
    id: 'footer', title: 'Footer', anchor: 'contact', icon: '▁',
    fields: [
      { key: 'footer.name', type: 'text', label: 'Name after ©', hint: 'The year updates itself.' },
      { key: 'footer.tagline', type: 'text', label: 'Tagline' },
    ],
  },
];
