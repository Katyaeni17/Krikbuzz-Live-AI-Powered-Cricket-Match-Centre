export function CricketArtwork() {
  return <svg aria-hidden="true" viewBox="0 0 440 300" className="pointer-events-none absolute right-0 top-0 h-auto w-full max-w-[480px] opacity-90">
    <defs>
      <linearGradient id="field" x1="0" x2="1" y1="0" y2="1">
        <stop stopColor="#91f27a"/><stop offset="1" stopColor="#287a4b"/>
      </linearGradient>
      <radialGradient id="glow">
        <stop stopColor="#b6ff99" stopOpacity=".3"/><stop offset="1" stopColor="#91f27a" stopOpacity="0"/>
      </radialGradient>
      <clipPath id="oval"><ellipse cx="240" cy="184" rx="168" ry="83" transform="rotate(-12 240 184)"/></clipPath>
    </defs>
    <ellipse cx="240" cy="152" rx="225" ry="150" fill="url(#glow)"/>
    <g fill="none" stroke="#a8efb0" strokeOpacity=".2">
      <ellipse cx="240" cy="184" rx="205" ry="105" transform="rotate(-12 240 184)"/>
      <ellipse cx="240" cy="184" rx="194" ry="98" transform="rotate(-12 240 184)"/>
      <ellipse cx="240" cy="184" rx="181" ry="91" transform="rotate(-12 240 184)"/>
    </g>
    <ellipse cx="240" cy="184" rx="168" ry="83" transform="rotate(-12 240 184)" fill="url(#field)" stroke="#c3ffac" strokeWidth="2"/>
    <g clipPath="url(#oval)" stroke="#174c32" strokeOpacity=".24" strokeWidth="20">
      {[0,1,2,3,4,5,6,7,8].map(i => <path key={i} d={`M ${48+i*48} 70 l -85 230`}/>)}
    </g>
    <g transform="translate(240 184) rotate(-12)">
      <ellipse rx="112" ry="53" fill="none" stroke="#e0ffd2" strokeOpacity=".6" strokeDasharray="4 4"/>
      <rect x="-15" y="-41" width="30" height="82" rx="3" fill="#d4bc83"/>
      <path d="M-13 -30 H13 M-13 30 H13" stroke="#fff5db" strokeWidth="2"/>
      <g stroke="#fff5db" strokeWidth="2" strokeLinecap="round">
        <path d="M-5 -34 v-9 M0 -34 v-9 M5 -34 v-9 M-5 34 v-9 M0 34 v-9 M5 34 v-9"/>
      </g>
    </g>
    <g fill="#dcffcd">
      {[0,1,2,3,4].map(i => <circle key={i} cx={58+i*9} cy={75-i*2} r="2.5"/>)}
      {[0,1,2,3,4].map(i => <circle key={i} cx={352+i*9} cy={39+i*2} r="2.5"/>)}
    </g>
    <g stroke="#9bdca6" strokeOpacity=".5" strokeWidth="2"><path d="M77 74 v33 M370 46 v36"/></g>
  </svg>;
}
