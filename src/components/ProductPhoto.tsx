// A product's picture at the till. The stored photo is asked for first (as the website does when it has no direct
// address), then the address; with neither, or offline before it was seen, the first letter of the name shows.
import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { gql } from '../api/graphql';

export interface PhotoInfo { hasPhoto?: boolean; imageUrl?: string }

// kept while the app is open only: pictures are too large for the phone's saved-screens store
const seen = new Map<string, string>();
let running = 0;
const queue: (() => void)[] = [];

/** At most four pictures are fetched at a time, so the till stays quick on a slow connection. */
function inTurn<T>(job: () => Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const start = () => {
      running++;
      job().then(resolve, reject).finally(() => { running--; queue.shift()?.(); });
    };
    if (running < 4) start(); else queue.push(start);
  });
}

export default function ProductPhoto({ tenantId, productId, name, hasPhoto, imageUrl }: PhotoInfo & { tenantId: string; productId: string; name: string }) {
  const [src, setSrc] = useState<string | null>(seen.get(productId) || null);
  const [broken, setBroken] = useState<string[]>([]);

  useEffect(() => {
    let alive = true;
    if (seen.has(productId)) { setSrc(seen.get(productId)!); return; }
    setSrc(null);
    if (!hasPhoto) { setSrc(imageUrl || null); return; }
    inTurn(() => gql<any>(`query($t:UUID!,$p:UUID!){ productPhoto(tenantId:$t, productId:$p) }`, { t: tenantId, p: productId }))
      .then((d) => {
        const photo: string | null = d?.productPhoto?.photo || null;
        if (photo) seen.set(productId, photo);
        if (alive) setSrc(photo || imageUrl || null);
      })
      .catch(() => { if (alive) setSrc(imageUrl || null); });
    return () => { alive = false; };
  }, [tenantId, productId, hasPhoto, imageUrl]);

  const show = src && !broken.includes(src) ? src : null;
  return (
    <View style={s.box}>
      {show
        ? <Image source={{ uri: show }} style={s.image} resizeMode="cover" onError={() => setBroken((b) => [...b, show])} accessibilityLabel={name} />
        : <Text style={s.letter}>{name?.[0]?.toUpperCase()}</Text>}
    </View>
  );
}

const s = StyleSheet.create({
  box: { width: '100%', aspectRatio: 4 / 3, borderRadius: 10, backgroundColor: '#EEF2FF', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', marginBottom: 8 },
  image: { width: '100%', height: '100%' },
  letter: { fontSize: 30, fontWeight: '700', color: '#1565C0' },
});
