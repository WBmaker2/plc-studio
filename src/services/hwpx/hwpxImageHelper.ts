import { escapeXml } from './xmlEscape';

export interface HwpxBinaryImage {
  id: string;
  href: string; // e.g. "BinData/img1.jpg"
  mediaType: 'image/jpeg' | 'image/png';
  bytes: Uint8Array;
  widthPx: number;
  heightPx: number;
  widthHwp: number;
  heightHwp: number;
}

/**
 * base64 문자열을 Node 및 브라우저 환경 모두에서 안전하게 Uint8Array로 디코딩합니다.
 */
function decodeBase64ToBytes(base64: string): Uint8Array {
  const cleaned = base64.replace(/\s+/g, '');
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(cleaned, 'base64'));
  }
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Data URL(JPEG/PNG)을 OWPML BinData 엔트리로 변환하고 지정된 최대 박스 안에 비율 유지로 맞춥니다.
 */
export function registerHwpxImage(
  binImages: HwpxBinaryImage[],
  dataUrl: string,
  options: {
    widthPx?: number;
    heightPx?: number;
    maxWidthHwp?: number;
    maxHeightHwp?: number;
  } = {},
): HwpxBinaryImage | null {
  const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png));base64,(.+)$/i);
  if (!match) return null;

  const rawMime = match[1]!.toLowerCase();
  const isPng = rawMime === 'image/png';
  const mediaType: 'image/jpeg' | 'image/png' = isPng ? 'image/png' : 'image/jpeg';
  const ext = isPng ? 'png' : 'jpg';
  const base64Payload = match[2]!;
  if (!base64Payload) return null;

  const bytes = decodeBase64ToBytes(base64Payload);
  const index = binImages.length + 1;
  const id = `img${index}`;
  const href = `BinData/${id}.${ext}`;

  const widthPx = Math.max(100, options.widthPx ?? 800);
  const heightPx = Math.max(100, options.heightPx ?? 600);
  const maxW = options.maxWidthHwp ?? 21500;
  const maxH = options.maxHeightHwp ?? 16500;

  const aspect = widthPx / heightPx;
  let widthHwp = maxW;
  let heightHwp = Math.round(widthHwp / aspect);
  if (heightHwp > maxH) {
    heightHwp = maxH;
    widthHwp = Math.round(heightHwp * aspect);
  }

  const entry: HwpxBinaryImage = {
    id,
    href,
    mediaType,
    bytes,
    widthPx,
    heightPx,
    widthHwp: Math.max(2000, widthHwp),
    heightHwp: Math.max(2000, heightHwp),
  };

  binImages.push(entry);
  return entry;
}

/**
 * OWPML (KS X 6101) <hp:pic> 인라인 이미지 요소 XML 생성
 */
export function buildPictureRunXml(
  image: HwpxBinaryImage,
  picId: string,
  altText = '',
): string {
  const w = image.widthHwp;
  const h = image.heightHwp;
  const orgW = image.widthPx * 75;
  const orgH = image.heightPx * 75;

  return `<hp:run charPrIDRef="0">
  <hp:pic id="${picId}" zOrder="0" numberingType="PICTURE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" href="" groupLevel="0" instid="${picId}" reverse="0">
    <hp:offset x="0" y="0"/>
    <hp:orgSz width="${orgW}" height="${orgH}"/>
    <hp:curSz width="${w}" height="${h}"/>
    <hp:flip horizontal="0" vertical="0"/>
    <hp:rotationInfo angle="0" centerX="${Math.round(w / 2)}" centerY="${Math.round(h / 2)}" rotateimage="1"/>
    <hp:renderingInfo>
      <hc:transMatrix e1="1" e2="0" e3="0" e4="0" e5="1" e6="0"/>
      <hc:scaMatrix e1="1" e2="0" e3="0" e4="0" e5="1" e6="0"/>
      <hc:rotMatrix e1="1" e2="0" e3="0" e4="0" e5="1" e6="0"/>
    </hp:renderingInfo>
    <hp:imgRect>
      <hc:pt0 x="0" y="0"/>
      <hc:pt1 x="${orgW}" y="0"/>
      <hc:pt2 x="${orgW}" y="${orgH}"/>
      <hc:pt3 x="0" y="${orgH}"/>
    </hp:imgRect>
    <hp:imgClip left="0" right="${orgW}" top="0" bottom="${orgH}"/>
    <hp:inMargin left="0" right="0" top="0" bottom="0"/>
    <hp:imgDim dimwidth="${orgW}" dimheight="${orgH}"/>
    <hc:img binaryItemIDRef="${escapeXml(image.id)}" bright="0" contrast="0" effect="REAL_PIC" alpha="0"/>
    <hp:effects/>
    <hp:sz width="${w}" widthRelTo="ABSOLUTE" height="${h}" heightRelTo="ABSOLUTE" protect="0"/>
    <hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="CENTER" vertOffset="0" horzOffset="0"/>
    <hp:outMargin left="0" right="0" top="80" bottom="80"/>
    <hp:shapeComment>${escapeXml(altText || image.id)}</hp:shapeComment>
  </hp:pic>
</hp:run>`;
}
