export function garden(){
  const tile=(x,y,c)=>`<g transform="translate(${x} ${y})"><path fill="${c[1]}" d="M-39 0L0 20V57L-39 37Z"/><path fill="${c[2]}" d="M39 0L0 20V57L39 37Z"/><path fill="${c[0]}" d="M0 -20L39 0L0 20L-39 0Z"/><path fill="#fff" opacity=".16" d="M-30 -2l9 -5 10 5-9 5zM4 4l7-4 7 4-7 4z"/><path d="M-39 0L0 20L39 0" fill="none" stroke="#fff" stroke-width="1.6" opacity=".5"/></g>`;
  const grass=['#b6d981','#87b764','#609257'],moss=['#79af6e','#558964','#34694d'],pine=['#5c9b72','#39765b','#295b48'],amber=['#f7c669','#e69b4b','#bd6c33'];
  const flower=(x,y,s)=>`<g transform="translate(${x} ${y}) scale(${s})"><path d="M-3 0v-50H4V0M-3-7H-18v-6h-8v-10h12v5h11M4-20h10v-6h12v-9H9v7H4" fill="#39744e"/><path fill="#fffef5" d="M-9-77H9V-66H22V-57H29V-41H16V-33H-16V-41H-29V-57H-22V-66H-9Z"/><path fill="#dfebd3" d="M-29-46h13v6H16v-6h13v5H16v8H-16v-8h-13Z"/><path fill="#f5b33b" d="M-10-58H10V-43H-10Z"/></g>`;
  const spark=(x,y)=>`<path transform="translate(${x} ${y})" fill="#e9ac45" d="M-2-10h4v8h7v4H2v8h-4V2h-7v-4h7z"/>`;
  return `<svg viewBox="0 0 460 320" aria-hidden="true"><defs><pattern id="dots" width="15" height="15" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".9" fill="#95af88"/></pattern></defs>
  <ellipse cx="230" cy="157" rx="220" ry="144" fill="url(#dots)" opacity=".5"/>
  <path d="M46 216L232 129L431 210L240 302Z" fill="#b1cea1" opacity=".5"/>
  ${tile(232,126,pine)}${tile(193,146,pine)}${tile(271,146,pine)}${tile(154,166,moss)}${tile(310,166,moss)}
  ${tile(232,166,moss)}${tile(193,186,moss)}${tile(271,186,pine)}${tile(232,206,pine)}
  ${tile(154,129,grass)}${tile(232,129,moss)}${tile(310,129,grass)}
  ${tile(232,92,grass)}${flower(232,94,1.05)}${flower(151,131,.57)}${flower(315,130,.52)}
  ${tile(193,149,grass)}${tile(271,149,amber)}${tile(232,169,grass)}${flower(224,171,.42)}
  ${tile(102,205,grass)}${flower(103,207,.49)}${tile(366,189,moss)}
  ${spark(101,105)}${spark(365,86)}${spark(302,260)}
  <path d="M62 174v-29l34-17m260 4 37 19v11m-58 81-17 8" fill="none" stroke="#55866a" stroke-dasharray="5 5" stroke-width="2"/></svg>`;
}
