(function (root) {
  'use strict';

  var GESTURES = ['idle', 'handoff', 'listen', 'wait', 'nod'];
  var EMOTIONS = ['neutral', 'satisfied', 'happy', 'angry', 'sad', 'curious', 'sleepy', 'surprised', 'shy', 'confident', 'worried', 'playful', 'focused'];
  var OUTFITS = ['none', 'study', 'vacation', 'social', 'food', 'artist', 'photographer', 'sailor', 'skater', 'skier', 'surfer', 'climber', 'dancer', 'singer', 'therapist'];

  
  var SVG = [
    `<svg class="mascot" viewBox="0 38 400 385" role="img" aria-label="LinguaMate raccoon">
    <defs>
      <linearGradient id="__UID__-coat" x2=".3" y2="1"><stop stop-color="#c1b7a6"/><stop offset=".57" stop-color="#aa9e8f"/><stop offset="1" stop-color="#857c71"/></linearGradient>
      <linearGradient id="__UID__-cream" x2="0" y2="1"><stop stop-color="#fff5dc"/><stop offset="1" stop-color="#ead8ba"/></linearGradient>
      <linearGradient id="__UID__-silk" x1="0" y1=".2" x2=".95" y2=".65"><stop stop-color="#853f58"/><stop offset=".32" stop-color="#c97588"/><stop offset=".56" stop-color="#f0acac"/><stop offset=".8" stop-color="#cc7788"/><stop offset="1" stop-color="#ae5d77"/></linearGradient>
      <path id="__UID__-brush" d="M-14 10C-6-29 18-48 28-85Q36-116 29-135C68-121 75-81 59-46C43-13 19 9-14 10Z"/>
      <clipPath id="__UID__-tail"><use href="#__UID__-brush"/></clipPath>
      <clipPath id="__UID__-eye-l"><ellipse cx="150" cy="197" rx="19" ry="21"/></clipPath>
      <clipPath id="__UID__-eye-r"><ellipse cx="250" cy="197" rx="19" ry="21"/></clipPath>
    </defs>
    <ellipse cx="207" cy="390" rx="88" ry="8" fill="#53452f" opacity=".09"/>
    <g transform="translate(247 365) rotate(14)"><g class="tail-emotion"><g class="tail-idle">
      <use href="#__UID__-brush" fill="url(#__UID__-coat)"/>
      <g clip-path="url(#__UID__-tail)" fill="#494548">
        <path d="M10-142H79V-105Q51-93 17-111Z M17-88Q45-70 75-84L70-63Q43-51 10-71Z M4-50Q29-33 60-43L45-22Q21-17-8-34Z"/>
      </g>
    </g></g></g>
    <g class="body">
      <g class="outfit outfit-skater">
        <g fill="#494548"><circle cx="145" cy="399" r="7"/><circle cx="256" cy="399" r="7"/></g>
        <path d="M145 397v2M256 397v2" stroke="#dec5a0" stroke-width="5" stroke-linecap="round"/>
        <path d="M104 380Q112 388 128 388H268Q283 388 294 377Q298 392 271 396H130Q105 395 104 380Z" fill="#ae6043"/>
        <path d="M107 381Q114 387 130 387H269Q282 387 293 378" fill="none" stroke="#485b58" stroke-width="4"/>
      </g>
      <g class="outfit outfit-skier" fill="none" stroke-linecap="round">
        <path d="M83 378Q90 385 103 385L268 389M130 389Q136 396 150 396L312 400" stroke="#397c85" stroke-width="7"/>
        <path d="M128 311L102 384M272 311L299 389" stroke="#706c65" stroke-width="3"/>
        <path d="M99 374L110 376M290 380L302 377" stroke="#495657" stroke-width="4"/>
      </g>
      <g class="outfit outfit-surfer" transform="rotate(12 274 314)">
        <path d="M277 200C307 227 307 329 289 376L274 387L263 375C249 314 249 235 277 200Z" fill="#e5a06a" stroke="#985b45" stroke-width="2"/>
        <path d="M277 205Q285 267 274 383" fill="none" stroke="#fff1c9" stroke-width="4"/>
        <path d="M257 285L298 261L298 272L257 296Z" fill="#397e80"/>
      </g>
      <g class="outfit outfit-climber">
        <rect x="116" y="270" width="116" height="85" rx="17" fill="#64765a"/>
        <rect x="113" y="280" width="22" height="59" rx="10" fill="#a9aa7d"/>
        <path d="M113 293H133M113 325H133" stroke="#5b644e" stroke-width="5"/>
        <path d="M265 306L283 382" stroke="#766245" stroke-width="4" stroke-linecap="round"/>
      </g>
      <g class="torso">
      <path class="fur" d="M157 251Q197 230 239 251C254 270 271 327 260 357Q251 383 203 382Q150 384 137 360C122 333 141 274 157 251Z" fill="url(#__UID__-coat)"/>
      <path class="fur" d="M157 346C156 308 176 278 199 284C225 278 247 324 240 354Q202 381 157 346Z" fill="url(#__UID__-cream)"/>
<g class="clothes">
        <path d="M153 250Q197 226 243 250C260 274 269 320 267 351L264 370Q204 389 132 371L129 350Q129 296 153 250Z" fill="var(--fabric)"/>
        <path d="M133 364Q202 380 264 363" fill="none" stroke="var(--seam)" stroke-width="2"/>
      </g>
      <g class="outfit outfit-skier" fill="none" stroke="#cbdad1" stroke-width="3">
        <path d="M200 268V372M143 305Q201 321 255 305M137 332Q202 348 262 332"/>
      </g>
      <g class="outfit outfit-surfer" fill="none" stroke="#75a69a" stroke-width="3">
        <path d="M157 269Q168 297 197 302Q230 295 244 268M197 302V373"/>
      </g>
      <g class="outfit outfit-social" fill="none" stroke="#adb6a8" stroke-width="3">
        <path d="M184 275L181 299M212 275L216 295M165 342L176 325H221L235 342Q200 351 165 342Z"/>
      </g>
      <g class="outfit outfit-vacation" fill="#ede0b8">
        <path d="M161 263L190 280L182 294L157 271Z M237 263L209 280L217 294L243 270Z"/>
        <path d="M200 283V369" fill="none" stroke="#578f83" stroke-width="2"/>
      </g>
            <g class="outfit outfit-food">
        <path d="M172 263L181 296M227 263L219 296" stroke="#aa713c" stroke-width="7"/>
        <path d="M177 287Q200 292 223 287L230 313L244 351Q200 370 156 351L170 313Z" fill="#e6ad60"/>
        <path d="M184 320H216V330Q201 345 184 330Z" fill="#cb8c47"/>
      </g>
      <g class="outfit outfit-photographer">
        <path d="M166 268L187 310H214L234 266" fill="none" stroke="#875d46" stroke-width="5"/>
        <rect x="173" y="301" width="54" height="36" rx="6" fill="#495357"/>
        <path d="M177 301H188L192 295H207L212 301H222" fill="#495357"/>
        <circle cx="201" cy="319" r="13" fill="#cbc1a6"/><circle cx="201" cy="319" r="9" fill="#354952"/>
        <circle cx="198" cy="316" r="3" fill="#9dc0ba"/><rect x="178" y="307" width="9" height="4" rx="1" fill="#eadbc0"/>
      </g>
      <g class="outfit outfit-sailor">
        <path d="M152 274L173 268L200 290L228 268L248 274L222 301L201 296L178 301Z" fill="#354e69"/>
        <path d="M159 275L179 295L200 290L220 295L241 275" fill="none" stroke="#ede7d7" stroke-width="2"/>
        <path d="M198 289L206 292L211 312L200 306L195 315L193 299Z" fill="#bd604e"/>
      </g>
      <path class="neck-scarf" d="M149 249Q195 270 248 247L243 269Q207 282 166 273L151 291L141 285L151 268Z" fill="#31776e"/>
      <path class="neck-scarf" d="M156 260Q194 277 234 262" stroke="#80a999" stroke-width="3" fill="none"/>
      <g class="outfit outfit-climber">
        <path d="M156 268L178 330M241 268L220 330" stroke="#536449" stroke-width="8"/>
        <path d="M144 335Q199 350 254 335" fill="none" stroke="#a35a39" stroke-width="9"/>
        <rect x="218" y="337" width="9" height="16" rx="4" transform="rotate(18 222 345)" fill="none" stroke="#eac081" stroke-width="3"/>
        <rect x="191" y="337" width="16" height="8" rx="2" fill="none" stroke="#e5bd77" stroke-width="3"/>
      </g>
      <g class="outfit outfit-dancer">
        <path d="M146 267L168 249C178 275 190 280 202 283Q217 281 231 249L250 267Q245 284 251 302L242 320Q202 331 150 317L145 304Q151 285 146 267Z" fill="#9e536a"/>
        <path d="M161 269Q185 289 228 306M236 270Q221 289 185 300" fill="none" stroke="#e1a2a4" stroke-width="2.5"/>
        <path d="M152 313Q199 325 244 313C250 330 268 339 284 342C272 354 259 357 242 358C211 369 172 371 128 355C135 345 145 328 152 313Z" fill="#8f5068"/>
        <path d="M152 310Q193 323 243 309C250 325 265 335 286 337C269 342 262 349 247 350C224 352 215 363 194 363Q160 363 127 352C140 337 148 322 152 310Z" fill="url(#__UID__-silk)"/>
        <path d="M172 319Q167 339 151 354Q169 351 179 321ZM209 321Q213 337 229 352Q218 335 217 320Z" fill="#8c465d" opacity=".32"/>
        <path d="M154 309Q196 321 243 308L245 315Q196 328 151 315Z" fill="#794057"/>
        <path d="M233 317Q250 315 257 322Q248 326 238 321Q249 330 246 339Q236 335 233 317Z" fill="#e7a4aa"/>
      </g>
      <g class="outfit outfit-singer">
        <path d="M154 269L175 265L201 299L226 265L246 272Q256 307 257 350L210 358L200 345L189 358L144 350Q141 310 154 269Z" fill="#4e5668"/>
        <path d="M168 266L189 272L201 299L177 286L180 279Z M233 266L211 274L201 299L226 286L222 280Z" fill="#859094"/>
        <path d="M220 305L229 296L235 304L242 300L239 309Z" fill="#df9e9f"/>
        <circle cx="200" cy="318" r="2.8" fill="#d8be90"/>
      </g>
      <g class="outfit outfit-therapist">
        <path d="M153 269L172 271L198 321L226 271L244 269Q260 307 256 352Q199 372 143 351Q138 311 153 269Z" fill="#79968a"/>
        <path d="M170 273L198 322L226 273" fill="none" stroke="#506f65" stroke-width="4"/>
        <circle cx="198" cy="332" r="2.5" fill="#e9ddbd"/>
      </g>
    </g>
    <g fill="#494548"><path class="bare-feet" d="M148 361Q163 354 181 365L187 381Q175 392 143 385Q133 379 148 361Z M217 365Q242 353 251 367Q270 385 249 387Q224 390 213 380Z"/>
      <g class="outfit outfit-dancer">
        <path d="M152 358Q163 362 175 360L177 376Q162 382 143 378Z M224 361L239 356L255 367Q258 373 249 376Q235 375 224 368Z" fill="#b0a292"/>
        <path d="M147 371Q160 379 177 371L181 380Q168 388 141 384Q132 382 136 378Z M235 366Q245 370 249 362Q259 363 266 369Q269 374 261 375Q246 379 234 372Z" fill="#bf7386"/>
        <path d="M151 362L170 373M170 362L153 373M230 360L246 368M241 359L235 368" fill="none" stroke="#efc3be" stroke-width="2.5"/>
      </g>
      <g class="outfit outfit-study" transform="rotate(-13 165 312)">
        <rect x="141" y="279" width="47" height="61" rx="4" fill="#733f38"/>
        <path d="M145 282H185V288H145Z" fill="#f0dfb9"/>
        <rect x="141" y="286" width="48" height="54" rx="3" fill="#a35a48"/>
        <path d="M148 287V338" stroke="#794336" stroke-width="3"/>
        <path d="M166 283H173V297L169 294L166 297Z" fill="#d6a148"/>
      </g>
      <g class="outfit outfit-therapist" transform="rotate(-14 160 319)">
        <rect x="142" y="292" width="41" height="51" rx="4" fill="#856548"/>
        <rect x="146" y="296" width="33" height="42" rx="2" fill="#fff0ce"/>
        <rect x="154" y="290" width="17" height="7" rx="2" fill="#788889"/>
        <path d="M155 311H171M155 317H167" stroke="#bda990" stroke-width="2"/>
      </g>
      <g class="arm arm-l"><path d="M150 282C132 283 122 311 129 326Q137 340 151 325C160 314 165 285 150 282Z"/><path class="sleeve" d="M150 280C138 280 131 293 128 305Q140 314 155 309C162 294 162 283 150 280Z"/><g class="open-paw">
        <ellipse cx="141" cy="322" rx="13" ry="11" fill="#514c4e"/>
        <ellipse cx="140" cy="325" rx="5" ry="3.6" fill="#bd9690"/>
        <path d="M134 319h1m4-2h1m4 1h1" stroke="#bd9690" stroke-width="3" stroke-linecap="round"/>
      </g></g>
      <g class="arm arm-r"><path d="M247 282C266 282 277 311 269 326Q260 340 247 325C237 312 233 285 247 282Z"/><path class="sleeve" d="M247 280C259 279 268 293 271 306Q258 314 245 308C237 293 237 283 247 280Z"/>
        <g class="outfit outfit-singer" transform="rotate(-24 254 314)">
          <rect x="250" y="282" width="9" height="40" rx="4" fill="#48565a"/>
          <ellipse cx="254" cy="280" rx="10" ry="13" fill="#70868a" stroke="#39494c" stroke-width="2"/>
          <path d="M246 277H262M246 282H262" stroke="#c6d1c9" stroke-width="2"/>
          <ellipse cx="254" cy="314" rx="8" ry="5" fill="#514c4e"/>
        </g>
        <g class="outfit outfit-artist" transform="rotate(18 261 319)">
          <rect x="258" y="282" width="5" height="46" rx="2" fill="#cd9955"/>
          <path d="M257 283L256 274H265L264 283Z" fill="#c8c5b2"/>
          <path d="M256 275Q251 268 262 254Q260 261 265 267Q268 273 264 275Z" fill="#39796d"/>
          <ellipse cx="259" cy="319" rx="7" ry="4" fill="#514c4e"/>
        </g>
        <g class="outfit outfit-food">
          <path d="M249 317Q254 329 271 327Q281 326 282 319Z" fill="#494548"/>
          <path d="M237 314Q269 306 303 314Q299 322 269 323Q244 322 237 314Z" fill="#4d877c"/>
          <ellipse cx="270" cy="314" rx="32" ry="4.5" fill="#d2e4d7"/>
          <path d="M251 312L255 294Q269 289 284 294L289 312Q289 318 270 318Q251 318 251 312Z" fill="#efb961"/>
          <path d="M257 298L255 311M282 298L285 311" stroke="#d89b4c" stroke-width="2.5" stroke-linecap="round"/>
          <path d="M255 294C255 288 284 288 285 294Q285 297 281 297Q278 297 278 301Q276 305 273 301L272 298Q263 300 255 296Z" fill="#aa5734"/>
          <circle cx="269" cy="288" r="5" fill="#b54642"/>
          <circle cx="267.5" cy="286.5" r="1.3" fill="#f8bf9f"/>
          <path d="M270 284Q270 279 275 277" fill="none" stroke="#455e46" stroke-width="1.8" stroke-linecap="round"/>
          <path d="M249 320Q251 315 257 316Q262 318 259 322Q254 325 249 320Z" fill="#514c4e"/>
        </g>
      </g>
    </g>
    <g class="head">
      <g class="ear ear-l"><path d="M111 175Q84 116 103 95Q124 88 161 134Z" fill="#514b49"/><path d="M116 148Q100 113 110 106Q125 106 145 134Z" fill="#dbad97"/></g>
      <g class="ear ear-r"><path d="M240 134Q275 88 296 96Q312 112 287 173Z" fill="#514b49"/><path d="M255 134Q278 106 288 108Q297 120 283 148Z" fill="#dbad97"/></g>
      <path d="M98 195Q98 142 153 122Q172 114 187 115L181 104Q198 104 209 116L221 109L220 117Q284 123 301 183L310 203L301 201L313 219L301 218Q277 260 206 273Q143 267 101 228L88 215L101 216L89 199Z" fill="url(#__UID__-coat)"/>
      <path d="M97 207Q127 217 156 199Q177 187 200 203Q222 187 245 201Q269 217 304 206Q280 252 204 269Q137 260 97 207Z" fill="url(#__UID__-cream)"/>
      <path d="M100 190C128 193 136 160 163 168Q181 171 198 200Q183 205 167 217C143 238 120 222 100 190Z M300 190C272 193 264 160 237 168Q219 171 202 200Q217 205 233 217C257 238 280 222 300 190Z" fill="#494548"/>
      <path class="brow brow-l" d="M130 172Q147 150 165 158Q171 161 166 165Q149 163 130 172Z" fill="#f5e9ce"/>
      <path class="brow brow-r" d="M234 159Q248 147 269 165Q251 160 237 167Q231 168 234 159Z" fill="#f5e9ce"/>
      <g transform="translate(41 55) scale(.78 .72)">`,
    '<g class="eye eye-l">',
    '<ellipse class="eye-white" cx="150" cy="197" rx="19" ry="21" fill="#FFFFFF"/>',
    '<g class="pupil"><circle cx="154" cy="197" r="15" fill="#2E3445"/><circle cx="146" cy="194" r="4" fill="#FFFFFF"/></g>',
    '<path class="eye-happy" d="M134 203 Q150 180 166 203" fill="none" stroke="#F5F1EA" stroke-width="6" stroke-linecap="round"/>',
    '<g clip-path="url(#__UID__-eye-l)">',
    '<g class="lid-top"><rect class="lid-blink" x="124" y="172" width="52" height="48" fill="#494548"/></g>',
    '<g class="lid-bottom"><rect x="124" y="194" width="52" height="28" fill="#494548"/></g>',
    '</g>',
    '</g>',
    '</g><g transform="translate(47 55) scale(.78 .72)">',
    '<g class="eye eye-r">',
    '<ellipse class="eye-white" cx="250" cy="197" rx="19" ry="21" fill="#FFFFFF"/>',
    '<g class="pupil"><circle cx="254" cy="197" r="15" fill="#2E3445"/><circle cx="246" cy="194" r="4" fill="#FFFFFF"/></g>',
    '<path class="eye-happy" d="M234 203 Q250 180 266 203" fill="none" stroke="#F5F1EA" stroke-width="6" stroke-linecap="round"/>',
    '<g clip-path="url(#__UID__-eye-r)">',
    '<g class="lid-top"><rect class="lid-blink" x="224" y="172" width="52" height="48" fill="#494548"/></g>',
    '<g class="lid-bottom"><rect x="224" y="194" width="52" height="28" fill="#494548"/></g>',
    '</g>',
    '</g>',

    '</g>',
    '<ellipse class="cheek" cx="136" cy="238" rx="14" ry="9" fill="#F4A9A0"/>',
    '<ellipse class="cheek" cx="264" cy="238" rx="14" ry="9" fill="#F4A9A0"/>',

    '<ellipse cx="200" cy="232" rx="37" ry="24" fill="#f7ead3"/>',
    '<path d="M187 214C187 205 213 205 213 214Q212 221 200 226Q188 221 187 214Z" fill="#302d30"/><path d="M192 213Q195 210 200 211" fill="none" stroke="#aaa099" stroke-width="2.4" stroke-linecap="round"/>',
    '<path d="M200 226 L200 234" stroke="#2E3445" stroke-width="3" stroke-linecap="round"/>',
    '<g class="mouth mouth-neutral"><path d="M188 238 Q200 248 212 238" fill="none" stroke="#2E3445" stroke-width="3.5" stroke-linecap="round"/></g>',
    '<g class="mouth mouth-satisfied"><path d="M184 236 Q200 253 216 236" fill="none" stroke="#2E3445" stroke-width="3.5" stroke-linecap="round"/></g>',
    '<g class="mouth mouth-happy">',
    '<path d="M182 234 Q200 264 218 234 Z" fill="#2E3445" stroke="#2E3445" stroke-width="3" stroke-linejoin="round"/>',
    '<path d="M191 243Q200 238 209 243Q200 252 191 243Z" fill="#dc938e"/>',
    '</g>',
    '<g class="mouth mouth-angry"><path d="M186 247 Q200 235 214 247" fill="none" stroke="#2E3445" stroke-width="3.5" stroke-linecap="round"/></g>',
    '<g class="mouth mouth-sad"><path d="M184 249 Q200 233 216 249" fill="none" stroke="#2E3445" stroke-width="3.5" stroke-linecap="round"/></g>',
    '<g class="mouth mouth-talk"><ellipse cx="200" cy="243" rx="9" ry="8" fill="#2E3445"/></g>',

    
    `<g class="mouth mouth-round"><ellipse cx="200" cy="241" rx="6" ry="8" fill="#403739"/></g>
    <g class="outfit outfit-skater" transform="rotate(-11 200 121)">
      <path d="M145 126Q147 89 187 87Q222 83 240 115L275 114Q287 118 276 124Q243 136 214 129Q174 126 145 134Z" fill="#517a72"/>
      <path d="M147 127Q182 117 222 121" stroke="#abc0a4" stroke-width="4" fill="none"/>
    </g>
    <g class="outfit outfit-skier">
      <path d="M110 185Q199 166 291 185" fill="none" stroke="#b26346" stroke-width="10"/>
      <path d="M125 182Q200 163 275 182L271 200Q266 215 235 213Q216 213 204 199Q200 194 195 200Q179 216 156 213Q132 211 129 201Z" fill="#a9d2d0" fill-opacity=".68" stroke="#535c64" stroke-width="5"/>
      <path d="M145 186L158 182M239 185L251 183" stroke="#e6f4ef" stroke-width="4" stroke-linecap="round"/>
    </g>
    <g class="outfit outfit-climber">
      <path d="M146 126Q148 84 193 83Q241 80 251 123Q206 141 146 132Z" fill="#dc9b4f"/>
      <path d="M147 124Q198 132 249 118" stroke="#68594b" fill="none" stroke-width="7"/>
      <rect x="192" y="117" width="22" height="13" rx="4" fill="#586060"/><circle cx="203" cy="123" r="4" fill="#fff1be"/>
    </g>
    <g class="outfit outfit-dancer" fill="#b7667f">
      <path d="M264 143Q235 114 249 110Q265 109 267 135Q279 110 291 117Q300 129 264 143Z"/>
      <circle cx="265" cy="138" r="5" fill="#efd6af"/>
    </g>
    <g class="outfit outfit-singer"><path d="M183 273L199 280L218 271L218 290L200 285L183 292Z" fill="#974f63"/><circle cx="200" cy="282" r="4" fill="#d69292"/></g>
    <g class="mouth mouth-worry"><path d="M187 244Q191 238 196 240T205 240Q210 237 214 241" fill="none" stroke="#41373a" stroke-width="3" stroke-linecap="round"/></g>
    <g class="mouth mouth-smirk"><path d="M191 241Q207 247 216 233" fill="none" stroke="#41373a" stroke-width="3" stroke-linecap="round"/></g>
    <g class="outfit outfit-artist" transform="rotate(-12 198 120)">
      <path d="M144 127Q125 122 143 105Q157 90 189 89Q221 85 243 99Q259 110 245 122Q210 135 144 127Z" fill="#a05353"/>
      <path d="M148 124Q199 130 243 116L241 125Q201 139 150 133Z" fill="#753f47"/>
      <path d="M194 90Q189 81 198 77" fill="none" stroke="#753f47" stroke-width="6" stroke-linecap="round"/>
    </g>
    <g class="outfit outfit-sailor">
      <path d="M152 122L143 95Q197 111 251 89L244 119Z" fill="#faf2df" stroke="#b6ae9b" stroke-width="2"/>
      <path d="M151 117Q200 128 245 111L244 121Q201 139 153 127Z" fill="#354e69"/>
    </g>`,
    '<g class="outfit outfit-study">',
    `<g stroke="#624739" stroke-width="3.4" fill="#fff5db" fill-opacity=".13">
      <ellipse cx="164" cy="209" rx="21" ry="13"/><ellipse cx="236" cy="209" rx="21" ry="13"/>
      <path d="M185 207Q200 199 215 207M143 206L114 193M257 206L285 192" fill="none"/>
    </g>`,
    '<path d="M168 108 L168 132 Q200 144 232 132 L232 108 Z" fill="#494548"/>',
    '<path d="M136 104 L200 84 L264 104 L200 124 Z" fill="#2E3445"/>',
    '<path d="M262 104 L262 136" stroke="#E76F51" stroke-width="3" stroke-linecap="round"/>',
    '<circle cx="262" cy="140" r="4.5" fill="#E76F51"/>',
    '</g>',

    
    '<g class="outfit outfit-vacation">',
    '<ellipse cx="200" cy="130" rx="112" ry="20" fill="#E9C987"/>',
    '<path d="M100 132Q196 155 300 130M121 126Q198 145 277 125" fill="none" stroke="#bd985c" stroke-width="2" stroke-dasharray="5 3"/>',
    '<path d="M164 128 Q166 84 200 84 Q234 84 236 128 Z" fill="#F0D59C"/>',
    '<path d="M165 114 Q200 122 235 114 L236 128 Q200 136 164 128 Z" fill="#2A9D8F"/>',
    '</g>',

    
    '<g class="outfit outfit-social">',
    '<path d="M112 198 C112 70 288 70 288 198" fill="none" stroke="#2E3445" stroke-width="8" stroke-linecap="round"/>',
    '<rect x="94" y="172" width="32" height="52" rx="13" fill="#2E3445"/>',
    '<rect x="274" y="172" width="32" height="52" rx="13" fill="#2E3445"/>',
    '<path d="M101 181V212M299 181V212" fill="none" stroke="#718383" stroke-width="4" stroke-linecap="round"/>',
    '<circle cx="110" cy="198" r="7" fill="#2A9D8F"/>',
    '<circle cx="290" cy="198" r="7" fill="#2A9D8F"/>',
    '</g>',

    
    '<g class="outfit outfit-food">',
    '<path d="M168 104 C148 100 150 64 178 68 C184 48 216 48 222 68 C250 64 252 100 232 104 Z" fill="#FFFFFF" stroke="#b9aa93" stroke-width="2.5"/>',
    '<rect x="166" y="98" width="68" height="20" rx="6" fill="#f5ead6" stroke="#b9aa93" stroke-width="2.5"/>',
    '</g>',
    '</g>', 
    '</g>', 

    
    '</svg>'
  ].join('');

  var uid = 0;

  function createMascot(container, options) {
    var host = typeof container === 'string' ? document.querySelector(container) : container;
    if (!host) throw new Error('Mascot.create: Missing container ' + container);
    options = options || {};

    var id = 'm' + (++uid);
    host.innerHTML = SVG.split('__UID__').join(id);
    var svg = host.querySelector('svg.mascot');

    var state = {
      emotion: options.emotion || 'neutral',
      outfit: options.outfit || 'none',
      gesture: 'idle',
      speaking: false
    };

    function apply() {
      svg.setAttribute('data-emotion', state.emotion);
      svg.setAttribute('data-outfit', state.outfit);
      svg.setAttribute('data-gesture', state.gesture);
      svg.setAttribute('data-speaking', state.speaking ? 'true' : 'false');
    }

    function pop() {
      svg.classList.remove('is-pop');
      void svg.getBoundingClientRect();
      svg.classList.add('is-pop');
    }

    apply();

    var api = {
      el: svg,
      setEmotion: function (e) {
        if (EMOTIONS.indexOf(e) < 0) { console.warn('Mascot: Unknown emotion ' + e); return api; }
        if (e !== state.emotion) { state.emotion = e; apply(); pop(); }
        return api;
      },
      setOutfit: function (o) {
        if (OUTFITS.indexOf(o) < 0) { console.warn('Mascot: Unknown outfit ' + o); return api; }
        if (o !== state.outfit) { state.outfit = o; apply(); }
        return api;
      },
      setGesture: function (gesture) {
        if (!GESTURES.includes(gesture)) return api;
        if (gesture === 'nod' && state.gesture === 'nod') {
          svg.removeAttribute('data-gesture');
          void svg.getBoundingClientRect();
        }
        state.gesture = gesture;
        apply();
        return api;
      },
      setSpeaking: function (on) {
        state.speaking = !!on;
        apply();
        return api;
      },
      getState: function () {
        return { emotion: state.emotion, outfit: state.outfit, gesture: state.gesture, speaking: state.speaking };
      },
      destroy: function () { host.innerHTML = ''; }
    };
    return api;
  }

  var Mascot = { create: createMascot, GESTURES: GESTURES, EMOTIONS: EMOTIONS, OUTFITS: OUTFITS };

  if (typeof module !== 'undefined' && module.exports) module.exports = Mascot;
  root.Mascot = Mascot;
})(typeof window !== 'undefined' ? window : this);
