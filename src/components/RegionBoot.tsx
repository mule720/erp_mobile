// Loads the company's currency and country once after sign-in, then draws the screens again so they follow.
import React, { useEffect, useState } from 'react';
import { gql } from '../api/graphql';
import { useAuth } from '../store/AuthContext';
import { getCurrency, isZambia, setRegion } from '../lib/region';

export default function RegionBoot({ children }: { children: React.ReactNode }) {
  const { tenant } = useAuth();
  const [seen, setSeen] = useState('');
  useEffect(() => {
    let live = true;
    setRegion({});                       // never show the previous business's currency
    setSeen('');
    if (tenant?.id) {
      gql<any>(`query($t:UUID!){ payrollRegion(tenantId:$t) }`, { t: tenant.id })
        .then((d) => {
          if (!live || !d?.payrollRegion) return;
          setRegion(d.payrollRegion);
          setSeen(`${getCurrency()}-${isZambia()}`);
        })
        .catch(() => { /* keep the defaults: a failed lookup must never stop anyone working */ });
    }
    return () => { live = false; };
  }, [tenant?.id]);
  return <React.Fragment key={seen === 'ZMW-true' ? '' : seen}>{children}</React.Fragment>;
}
