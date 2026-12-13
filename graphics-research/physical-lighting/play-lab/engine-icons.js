// Inline Lucide-style line icons; no runtime library or network dependency.
const paths={
 hammer:'<path d="m15 12-8.373 8.373a1 1 0 0 1-2.828-2.828L12.172 9.172"/><path d="m18 15 4-4"/><path d="m21.5 11.5-1.914-1.914A2 2 0 0 1 19 8.172V7l-2.26-2.26a6 6 0 0 0-4.243-1.76H9l1.08 1.08A6 6 0 0 1 11.828 8.3V10l2 2h1.172a2 2 0 0 1 1.414.586L18.5 14.5"/>',
 settings:'<path d="M12 2h.1a2 2 0 0 1 2 2v.2a2 2 0 0 0 1 1.7l.4.2a2 2 0 0 0 2 0l.2-.1a2 2 0 0 1 2.7.7l.2.3a2 2 0 0 1-.7 2.7l-.2.1a2 2 0 0 0-1 1.7v.5a2 2 0 0 0 1 1.7l.2.1a2 2 0 0 1 .7 2.7l-.2.3a2 2 0 0 1-2.7.7l-.2-.1a2 2 0 0 0-2 0l-.4.2a2 2 0 0 0-1 1.7v.2a2 2 0 0 1-2 2h-.2a2 2 0 0 1-2-2v-.2a2 2 0 0 0-1-1.7l-.4-.2a2 2 0 0 0-2 0l-.2.1a2 2 0 0 1-2.7-.7l-.2-.3a2 2 0 0 1 .7-2.7l.2-.1a2 2 0 0 0 1-1.7v-.5a2 2 0 0 0-1-1.7l-.2-.1a2 2 0 0 1-.7-2.7l.2-.3a2 2 0 0 1 2.7-.7l.2.1a2 2 0 0 0 2 0l.4-.2a2 2 0 0 0 1-1.7V4a2 2 0 0 1 2-2z"/><circle cx="12" cy="12" r="3"/>',
 orbit:'<path d="M20 11.5a8 8 0 0 1-8.5 8.5M4 12.5a8 8 0 0 1 8.5-8.5"/><circle cx="19" cy="6" r="3"/><circle cx="5" cy="18" r="3"/><circle cx="12" cy="12" r="2"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/>',
 moon:'<path d="M20.985 12.486A9 9 0 1 1 11.514 3.015 7 7 0 0 0 20.985 12.486Z"/>',
 star:'<path d="M11.5 2.9a.55.55 0 0 1 1 0l2.7 5.5 6.1.9a.55.55 0 0 1 .3.94l-4.4 4.3 1.04 6.1a.55.55 0 0 1-.8.58L12 18.35l-5.44 2.86a.55.55 0 0 1-.8-.58l1.04-6.1-4.4-4.3a.55.55 0 0 1 .3-.94l6.1-.9z"/>',
 reset:'<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
};
export function engineIcon(name,color='currentColor',size=18){
 return '<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="'+color+'" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="flex:none;vertical-align:middle">'+paths[name]+'</svg>';
}
