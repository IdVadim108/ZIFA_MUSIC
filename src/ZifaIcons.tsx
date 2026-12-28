/** Original, simplified vector glyphs inspired by the selected Kazakh ornaments.
 *  All three share the exact 24×24 navigation grid and inherit the active tab colour.
 */
type IconProps = { size?: number; strokeWidth?: number }
export function ShanyrakIcon({size=23,strokeWidth=1.7}:IconProps) {
  return <svg data-zifa-icon="shanyrak" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10.25"/>
    <path strokeWidth={strokeWidth*.78} d="M5.5 4.3 12 10.2 18.5 4.3 M4.3 5.9 10.2 12 4.3 18.1 M19.7 5.9 13.8 12 19.7 18.1 M5.5 19.7 12 13.8 18.5 19.7"/>
  </svg>
}
export function IrekIcon({size=23,strokeWidth=1.7}:IconProps) {
  return <svg data-zifa-icon="irek" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
    <path d="M2 15.3 5.7 11.7 9.1 14.8 13.6 8.9 18 14.3 20.7 11.6 22 13.2"/>
  </svg>
}
export function KoshkarIcon({size=23,strokeWidth=1.7}:IconProps) {
  return <svg data-zifa-icon="koshkar" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 21V8L8.6 4.4H4.8L1.8 7.4V10.6L4.4 13.2H8.4V10.2L6.7 8.4H5.2 M12 8l3.4-3.6h3.8l3 3v3.2l-2.6 2.6h-4v-3l1.7-1.8h1.5"/>
  </svg>
}
