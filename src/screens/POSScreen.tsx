import { getCurrency, isZambia, getLabels } from '../lib/region';
import React, { useEffect, useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  TextInput, Alert, ActivityIndicator, Modal, Platform, Image, Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { gql } from '../api/graphql';
import { useAuth } from '../store/AuthContext';
import BarcodeScannerModal from '../components/BarcodeScannerModal';
import PosShiftBar from '../components/PosShiftBar';
import { useRole } from '../store/RoleContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ProductPhoto, { PhotoInfo } from '../components/ProductPhoto';
import QtyStepper from '../components/QtyStepper';
import { EMPTY_PRICE_BOOK, PriceBook, tiersFor, unitPriceFor } from '../lib/pricing';
import { matchCode, suggest } from '../lib/productCode';
import { productByCode, setProductBarcode } from '../api/aiApi';
import { getCompanyProfile, companyLines, CompanyProfile } from '../api/company';
import { netState, subscribeNet } from '../offline/net';
import { addSale, newId, pendingSales, removeSale, sendNow, soldNotSent, subscribeOutbox, PendingSale } from '../offline/outbox';

const NAVY = '#1565C0';
const GOLD = '#1565C0';
const GREEN = '#16A34A';

// the same ways to pay as the website's till
const PAYMENT_METHODS = [
  { value: 'cash', label: 'Cash' }, { value: 'card', label: 'Card' }, { value: 'card_tap', label: 'Tap to Pay' },
  { value: 'mobile_money', label: 'Mobile Money' }, { value: 'credit', label: 'Credit' }, { value: 'bank_transfer', label: 'Bank Transfer' },
];
const NEEDS_REF = ['card', 'mobile_money', 'bank_transfer'];
const methodName = (v: string) => PAYMENT_METHODS.find(m => m.value === v)?.label || v;

const fmt = (n: any) => new Intl.NumberFormat('en-ZM', { style: 'currency', currency: getCurrency(), maximumFractionDigits: 2 }).format(Number(n ?? 0));

interface Product extends PhotoInfo { id: string; name: string; sku: string; barcode?: string; unitPrice: number; stockLevel: number | null; category: string; kind?: string; unitCost?: number; }
interface CartItem { product: Product; qty: number; price: number; }

export default function POSScreen() {
  const { tenant, user } = useAuth();
  const tenantId = tenant?.id || '';
  const userId = user?.id || '';
  const [vatRate, setVatRate] = useState(0.16);   // the business's own rate, saved on the phone for offline use
  const [unsent, setUnsent] = useState<PendingSale[]>([]);
  const role = useRole();
  const insets = useSafeAreaInsets();
  // the company's logo, name, address, contact and TPIN at the top of the receipt, as on the web
  const [company, setCompany] = useState<CompanyProfile | null>(null);
  useEffect(() => { getCompanyProfile(tenantId).then(setCompany); }, [tenantId]);

  const [products, setProducts] = useState<Product[]>([]);
  const [filtered, setFiltered] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [rawCart, setCart] = useState<CartItem[]>([]);
  // bulk and customer-type prices: each line is priced from its quantity and the customer type
  const [book, setBook] = useState<PriceBook>(EMPTY_PRICE_BOOK);
  const [priceGroupId, setPriceGroupId] = useState('');
  const cart = rawCart.map(i => ({ ...i, price: unitPriceFor(book, i.product.id, i.product.unitPrice, i.qty, priceGroupId || null) }));
  const [isB2B, setIsB2B] = useState(false);
  const [buyerTpin, setBuyerTpin] = useState('');
  const [buyerName, setBuyerName] = useState('');
  const [notes, setNotes] = useState('');
  const [zraActive, setZraActive] = useState(false);
  const [tapReady, setTapReady] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCart, setShowCart] = useState(false);
  const [showPayment, setShowPayment] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [payMethod, setPayMethod] = useState('cash');
  const [cashReceived, setCashReceived] = useState('');
  const [reference, setReference] = useState('');
  const [activeCategory, setActiveCategory] = useState('All');
  const [lastReceipt, setLastReceipt] = useState<any>(null);
  const [showScanner, setShowScanner] = useState(false);
  const [unknownCode, setUnknownCode] = useState<string | null>(null);   // a scanned code no product has yet
  const [pickText, setPickText] = useState('');

  const load = useCallback(async () => {
    try {
      // The same list the web till uses: what can be sold NOW. A made-to-order item (tea, coffee, a pie) is counted from its ingredients
      // and from the extras each sale uses up (cup, lid, straw, box); things that cannot be sold are not offered.
      let prods: Product[];
      try {
        const c = await gql<any>(`query($t:UUID!,$b:UUID){ posCatalogue(tenantId:$t, branchId:$b, limit:500) }`, { t: tenantId, b: role.branchId || null });
        prods = (c?.posCatalogue || []).map((p: any) => ({
          id: p.id, name: p.name, sku: p.sku || '', barcode: p.barcode || undefined, unitPrice: Number(p.sellingPrice || 0),
          stockLevel: p.available ?? null, category: p.category || '', kind: p.kind, unitCost: p.unitCost,
        }));
      } catch {
        const d = await gql<any>(`{ supplyChainProducts }`);
        prods = (d?.supplyChainProducts || [])
          .filter((p: any) => p.is_active !== false && p.isActive !== false)
          .map((p: any) => ({
            id: p.id, name: p.name, sku: p.sku || '', barcode: p.barcode || undefined,
            unitPrice: p.unit_price ?? p.unitPrice ?? p.price ?? 0, stockLevel: p.stock ?? p.stock_level ?? p.stockLevel ?? null, category: p.category || '',
          }));
      }
      setProducts(prods); setFiltered(prods.filter(p => p.stockLevel === null || p.stockLevel > 0));
      // which products have a picture; the till is already usable while this is fetched
      gql<any>(`{ supplyChainProducts(limit: 500) }`).then(d => {
        const photos = new Map<string, any>((d?.supplyChainProducts || []).map((r: any) => [r.id, r]));
        setProducts(ps => ps.map(p => {
          const r = photos.get(p.id);
          return r ? { ...p, hasPhoto: !!r.hasPhoto, imageUrl: r.imageUrl || undefined } : p;
        }));
      }).catch(() => {});   // no pictures is not a reason to stop selling
    } catch {} finally { setLoading(false); }
  }, [tenantId]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!tenantId) return;
    gql<any>(`query($t:UUID!){ priceBook(tenantId:$t) }`, { t: tenantId })
      .then(d => { const b = d?.priceBook; if (b) setBook({ groups: b.groups || [], tiers: b.tiers || [], customerGroups: b.customerGroups || {} }); })
      .catch(() => {});   // standard prices
    gql<any>(`query($tenantId:UUID!){ zraConfig(tenantId:$tenantId){ isActive } }`, { tenantId })
      .then(d => setZraActive(!!d?.zraConfig?.isActive)).catch(() => {});
    gql<any>(`query($tenantId:UUID!){ integrationConfigs(tenantId:$tenantId){ targetSystem isEnabled syncConfig } }`, { tenantId })
      .then(d => {
        const c = (d?.integrationConfigs || []).find((x: any) => x.targetSystem === 'payment');
        const sync = typeof c?.syncConfig === 'string' ? JSON.parse(c.syncConfig) : c?.syncConfig;
        setTapReady(!!(c?.isEnabled && sync?.default_terminal_id));
      }).catch(() => setTapReady(null));   // not allowed to see the setup: say nothing
  }, [tenantId]);

  useEffect(() => {
    if (!tenantId) return;
    gql<any>(`query($t:UUID!){ posSettings(tenantId:$t) }`, { t: tenantId })
      .then(d => { const r = Number(d?.posSettings?.vatRate); if (Number.isFinite(r) && r >= 0 && r < 1) setVatRate(r); })
      .catch(() => {});   // an older server, or offline with nothing saved yet: the standard rate
  }, [tenantId]);

  useEffect(() => {
    if (!tenantId || !userId) return;
    // how many were waiting when we last looked, so that one leaving the list (sent) refreshes the stock figures
    let count = 0;
    pendingSales({ tenantId, userId }).then(list => { count = Math.max(count, list.length); setUnsent(list); }).catch(() => {});
    return subscribeOutbox(() => {
      pendingSales({ tenantId, userId }).then(list => {
        setUnsent(list);
        if (count > list.length && netState().online) load();   // sales went through: fetch the new stock figures
        count = list.length;
      }).catch(() => {});
    });
  }, [tenantId, userId, load]);

  // back online: fresh prices and stock
  useEffect(() => { let was = netState().online; return subscribeNet(n => { if (n.online && !was) load(); was = n.online; }); }, [load]);

  // what is left once the sales still on this phone are counted
  const reserved = soldNotSent(unsent);
  const left = (p: Product) => (p.stockLevel === null ? null : p.stockLevel - (reserved[p.id] || 0));

  const categories = ['All', ...Array.from(new Set(products.map(p => p.category).filter(Boolean)))];

  useEffect(() => {
    let list = products.filter(p => p.stockLevel === null || (left(p) as number) > 0);      // used-up items are not offered, as on the web
    if (activeCategory !== 'All') list = list.filter(p => p.category === activeCategory);
    if (search) {
      const q = search.toLowerCase();
      list = list.filter(p =>
        p.name?.toLowerCase().includes(q) || p.sku?.toLowerCase().includes(q) || p.barcode?.toLowerCase().includes(q));
    }
    setFiltered(list);
  }, [search, activeCategory, products, unsent]);

  // never more than there is to sell (services have no limit)
  const capped = (product: Product, qty: number) => {
    const most = left(product);
    return most === null ? qty : Math.min(qty, Math.max(0, most));
  };

  const addToCart = (product: Product) => {
    setCart(c => {
      const existing = c.find(i => i.product.id === product.id);
      if (existing) return c.map(i => i.product.id === product.id ? { ...i, qty: capped(product, i.qty + 1) } : i);
      return capped(product, 1) > 0 ? [...c, { product, qty: 1, price: product.unitPrice }] : c;
    });
  };

  // Every active product is already loaded client-side (see load(), no
  // server pagination for POS), so a scan just needs to find the match
  // already in memory - no extra round-trip like the web version needs.
  const handleBarcodeScanned = useCallback(async (code: string) => {
    setShowScanner(false);
    const trimmed = code.trim();
    // barcode, SKU, our own label code, id or exact name: no AI involved
    let match = matchCode(products, trimmed);
    if (!match) {
      // the list on screen may be out of date: ask the server before giving up
      try {
        const found = await productByCode(tenantId, trimmed);
        if (found) match = products.find(p => p.id === found.id) || null;
      } catch { /* offline: fall through */ }
    }
    if (match) { addToCart(match); return; }
    // not known yet: let the cashier pick the product, and remember the code against it
    setPickText('');
    setUnknownCode(trimmed);
  }, [products, tenantId]);

  const addScanned = async (product: Product, remember: boolean) => {
    const code = unknownCode;
    setUnknownCode(null);
    addToCart(product);
    if (remember && code) {
      try {
        await setProductBarcode(tenantId, product.id, code);
        setProducts(ps => ps.map(p => (p.id === product.id ? { ...p, barcode: code } : p)));
        Alert.alert('Code remembered', `Next time this code is scanned it will add ${product.name}.`);
      } catch (e: any) { Alert.alert('Added to the cart, but the code was not saved', e?.message); }
    }
  };

  const removeFromCart = (productId: string) => setCart(c => c.filter(i => i.product.id !== productId));
  const updateQty = (productId: string, qty: number) => {
    if (qty <= 0) { removeFromCart(productId); return; }
    setCart(c => c.map(i => i.product.id === productId ? { ...i, qty: capped(i.product, qty) } : i));
  };

  const clearSale = () => {
    setCart([]); setShowPayment(false); setCashReceived(''); setReference(''); setNotes('');
    setPriceGroupId(''); setIsB2B(false); setBuyerTpin(''); setBuyerName(''); setPayMethod('cash');
  };

  const subtotal = cart.reduce((sum, i) => sum + i.price * i.qty, 0);
  const tax = Math.round((subtotal * vatRate + Number.EPSILON) * 100) / 100;
  const total = Math.round((subtotal + tax + Number.EPSILON) * 100) / 100;
  const cartCount = cart.reduce((sum, i) => sum + i.qty, 0);
  const change = payMethod === 'cash' && cashReceived ? parseFloat(cashReceived) - total : 0;

  // Cash, online or off: kept on the phone first, then sent. The server records it once, all or nothing.
  const sellForCash = async () => {
    const owner = { tenantId, userId };
    const sale: PendingSale = {
      clientId: newId(), soldAt: new Date().toISOString(), status: 'waiting', total: total.toFixed(2),
      lines: cart.map(i => ({ productId: i.product.id, description: i.product.name, quantity: i.qty, unitPrice: i.price, taxRate: vatRate })),
    };
    await addSale(owner, sale);
    const receipt = { items: [...cart], subtotal, tax, total, method: 'cash', change };
    // known to be offline: do not keep the customer waiting for a request that cannot get through
    const result = netState().online ? await sendNow(owner, sale.clientId) : { state: 'waiting' as const };
    if (result.state === 'attention') {
      // Refused while the customer is still here: nothing was recorded, so fix it now.
      await removeSale(owner, sale.clientId);
      Alert.alert('Sale not recorded', result.error || 'The server refused this sale.');
      return;
    }
    setLastReceipt(result.state === 'sent'
      ? { ...receipt, receiptNumber: ('invoiceNumber' in result && result.invoiceNumber) || 'Cash sale' }
      : { ...receipt, receiptNumber: `Phone ref ${sale.clientId.slice(0, 8).toUpperCase()}`, notSent: true });
    clearSale();
  };

  const processPayment = async () => {
    if (cart.length === 0) { Alert.alert('Empty Cart', 'Add items before processing payment'); return; }
    if (payMethod === 'cash' && parseFloat(cashReceived || '0') < total) {
      Alert.alert('Insufficient', 'Cash received is less than total'); return;
    }
    const customerName = isB2B ? buyerName.trim() : '';
    if (isB2B && !customerName) { Alert.alert('Company name needed', 'Type the company name for a B2B invoice.'); return; }
    setProcessing(true);
    // A plain cash sale to a walk-in customer can be made with or without internet. Anything more needs the server now.
    const plainCash = payMethod === 'cash' && !isB2B && !notes.trim();
    if (plainCash && !(zraActive && netState().online)) {
      try { await sellForCash(); }
      catch (e: any) { Alert.alert('The sale was not saved', e?.message); }
      finally { setProcessing(false); }
      return;
    }
    if (!netState().online) {
      setProcessing(false);
      Alert.alert("You're offline", 'Offline, the till takes cash from a walk-in customer without notes. For anything else, wait for the connection.');
      return;
    }
    try {
      const today = new Date().toISOString().slice(0, 10);
      // productId is what makes posting the sale take the item (or a made item's ingredients and extras) out of stock and book the cost
      const lines = JSON.stringify(cart.map(i => ({
        productId: i.product.id,
        description: i.product.name,
        quantity: i.qty,
        unitPrice: i.price,
        taxRate: vatRate,
      })));
      const note = [notes.trim() || 'POS sale', isB2B && buyerTpin.trim() ? `Buyer ${getLabels().tax_id} ${buyerTpin.trim()}` : ''].filter(Boolean).join(' - ');
      // 1. Create invoice
      const inv = await gql<any>(
        `mutation($t:UUID!,$input:SalesInvoiceInput!){createSalesInvoice(tenantId:$t,input:$input){ok error invoice{id invoiceNumber totalAmount}}}`,
        { t: tenantId, input: { customerName: customerName || 'Walk-in Customer', invoiceDate: today, dueDate: today, currency: getCurrency(), notes: note, lines } }
      );
      const invoiceResult = inv?.createSalesInvoice;
      if (!invoiceResult?.ok) throw new Error(invoiceResult?.error || 'Failed to create invoice');
      const invoiceId = invoiceResult.invoice?.id;
      const invoiceNumber = invoiceResult.invoice?.invoiceNumber || 'POS-SALE';
      // 2. Post invoice
      // The sale must be posted (revenue, VAT, stock and cost of sales) BEFORE the money is recorded; if posting fails, stop here
      const posted = await gql<any>(`mutation($id:UUID!,$m:String!){postSalesInvoice(invoiceId:$id,paymentMode:$m){ok error approvalPending}}`, { id: invoiceId, m: payMethod });
      if (posted?.postSalesInvoice?.approvalPending) {
        Alert.alert('Sale pending approval', 'The sale has been submitted and is waiting for approval.');
        clearSale();
        return;
      }
      if (!posted?.postSalesInvoice?.ok) throw new Error(posted?.postSalesInvoice?.error || 'The sale could not be posted. Nothing was charged.');
      const base = { receiptNumber: invoiceNumber, items: [...cart], subtotal, tax, total, method: payMethod, change, customer: customerName };
      // 3. Record payment. A sale on credit has none yet: the customer owes the invoice.
      if (payMethod === 'credit') { setLastReceipt({ ...base, waiting: 'credit' }); clearSale(); load(); return; }
      const paid = await gql<any>(
        `mutation($id:UUID!,$a:Decimal!,$m:String!,$r:String,$n:String){recordCashSaleReceipt(invoiceId:$id,amount:$a,paymentMethod:$m,reference:$r,notes:$n){ok error checkoutUrl tapSessionId receipt{id receiptNumber}}}`,
        { id: invoiceId, a: Number(invoiceResult.invoice?.totalAmount ?? total).toFixed(2), m: payMethod, r: reference || undefined, n: note }
      );
      const result = paid?.recordCashSaleReceipt;
      if (!result?.ok) throw new Error(result?.error || 'The payment could not be recorded.');
      // card, mobile money, bank transfer and tap are only requested at this point: the customer has not paid yet
      const waiting = result.tapSessionId ? 'tap' : payMethod !== 'cash' ? 'payment' : undefined;
      let zra: string | undefined;
      if (isZambia() && zraActive && result.receipt?.id && !result.tapSessionId) {
        try {
          const items = cart.map(i => JSON.stringify({
            itemCd: i.product.sku, itemClsCd: '5020230602', itemNm: i.product.name, barcode: i.product.barcode || i.product.sku,
            qty: i.qty, unitPriceIncl: i.price, vatCatCd: 'A',
          }));
          const z = await gql<any>(`mutation($receiptId:UUID!,$items:[String!]!){submitSaleToZra(receiptId:$receiptId,items:$items){ok error rcptNo}}`,
            { receiptId: result.receipt.id, items });
          if (z?.submitSaleToZra?.ok) zra = `Submitted to ZRA Smart Invoice ${z.submitSaleToZra.rcptNo || ''}`;
          else Alert.alert('ZRA submission failed', z?.submitSaleToZra?.error || 'Could not submit to ZRA Smart Invoice.');
        } catch (e: any) { Alert.alert('ZRA submission failed', e?.message); }
      }
      setLastReceipt({ ...base, receiptNumber: result.receipt?.receiptNumber || invoiceNumber, waiting, checkoutUrl: result.checkoutUrl || undefined, zra });
      clearSale();
      load();
    } catch (e: any) { Alert.alert('Error', e.message); } finally { setProcessing(false); }
  };

  if (loading) return <View style={s.center}><ActivityIndicator size="large" color={NAVY} /></View>;

  // Receipt screen
  if (lastReceipt) {
    return (
      <ScrollView style={{ flex: 1, backgroundColor: '#F1F5F9' }}>
        <View style={s.receiptCard}>
          <View style={[s.receiptHeader, lastReceipt.waiting && { backgroundColor: '#B45309' }]}>
            <Text style={s.receiptTick}>{lastReceipt.waiting ? '…' : '✓'}</Text>
            <Text style={s.receiptTitle}>{lastReceipt.notSent ? 'Saved on this phone' : lastReceipt.waiting === 'credit' ? 'Sold on credit: not paid yet'
              : lastReceipt.waiting === 'tap' ? 'Waiting for the tap' : lastReceipt.waiting ? 'Waiting for payment' : 'Payment Successful'}</Text>
            <Text style={s.receiptNum}>{lastReceipt.receiptNumber}</Text>
            {lastReceipt.notSent && <Text style={s.receiptNum}>Not yet in your books. It will be sent when the connection returns.</Text>}
            {(lastReceipt.waiting === 'payment' || lastReceipt.waiting === 'tap') && <Text style={[s.receiptNum, { textAlign: 'center' }]}>Check the payment has arrived before you hand over the goods.</Text>}
            {!!lastReceipt.zra && <Text style={s.receiptNum}>{lastReceipt.zra}</Text>}
          </View>
          <View style={s.receiptBody}>
            {company && (company.name || company.logo) && (
              <View style={s.coBlock}>
                {!!company.logo && <Image source={{ uri: company.logo }} style={s.coLogo} resizeMode="contain" />}
                <Text style={s.coName}>{company.name}</Text>
                {companyLines(company).map((l, i) => <Text key={i} style={s.coLine}>{l}</Text>)}
              </View>
            )}
            {lastReceipt.items.map((item: CartItem) => (
              <View key={item.product.id} style={s.receiptRow}>
                <View style={{ flex: 1 }}>
                  <Text style={s.receiptItem}>{item.product.name}</Text>
                  <Text style={s.receiptLabel}>{item.qty} × {fmt(item.price)}</Text>
                </View>
                <Text style={s.receiptAmt}>{fmt(item.price * item.qty)}</Text>
              </View>
            ))}
            <View style={s.divider} />
            <View style={s.receiptRow}><Text style={s.receiptLabel}>Subtotal</Text><Text style={s.receiptAmt}>{fmt(lastReceipt.subtotal)}</Text></View>
            <View style={s.receiptRow}><Text style={s.receiptLabel}>VAT ({+(vatRate * 100).toFixed(2)}%)</Text><Text style={s.receiptAmt}>{fmt(lastReceipt.tax)}</Text></View>
            <View style={[s.receiptRow, { marginTop: 4 }]}><Text style={s.receiptTotal}>TOTAL</Text><Text style={s.receiptTotal}>{fmt(lastReceipt.total)}</Text></View>
            <View style={s.receiptRow}><Text style={s.receiptLabel}>Payment</Text><Text style={s.receiptAmt}>{methodName(lastReceipt.method)}</Text></View>
            {!!lastReceipt.customer && <View style={s.receiptRow}><Text style={s.receiptLabel}>Customer</Text><Text style={s.receiptAmt}>{lastReceipt.customer}</Text></View>}
            {lastReceipt.method === 'cash' && lastReceipt.change > 0 && (
              <View style={s.receiptRow}><Text style={[s.receiptLabel, { color: GREEN }]}>Change</Text><Text style={[s.receiptAmt, { color: GREEN }]}>{fmt(lastReceipt.change)}</Text></View>
            )}
          </View>
        </View>
        {!!lastReceipt.checkoutUrl && (
          <TouchableOpacity style={[s.newSaleBtn, { marginBottom: 0, backgroundColor: GREEN }]} onPress={() => Linking.openURL(lastReceipt.checkoutUrl)}>
            <Text style={s.newSaleTxt}>Open payment page</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity style={s.newSaleBtn} onPress={() => setLastReceipt(null)}>
          <Text style={s.newSaleTxt}>New Sale</Text>
        </TouchableOpacity>
      </ScrollView>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#F1F5F9' }}>
      <PosShiftBar />
      {/* Search Bar */}
      <View style={s.searchBar}>
        <TextInput
          style={s.searchInput}
          value={search}
          onChangeText={setSearch}
          placeholder="Search by name, SKU or barcode…"
          placeholderTextColor="#94A3B8"
        />
        {/* expo-camera has no barcode-scanning support on web - hide the
            entry point there rather than open a scanner that can never
            detect anything (web POS scanning lives in erp_frontend). */}
        {Platform.OS !== 'web' && (
          <TouchableOpacity style={s.scanBtn} onPress={() => setShowScanner(true)}>
            <Ionicons name="scan-outline" size={20} color="#fff" />
          </TouchableOpacity>
        )}
      </View>

      {/* Category chips */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.catScroll} contentContainerStyle={{ paddingHorizontal: 12, gap: 8 }}>
        {categories.map(cat => (
          <TouchableOpacity key={cat} style={[s.catChip, activeCategory === cat && s.catChipActive]} onPress={() => setActiveCategory(cat)} activeOpacity={0.7}>
            <Text style={[s.catChipTxt, activeCategory === cat && s.catChipTxtActive]}>{cat}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Product Grid */}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={[s.grid, cart.length > 0 && { paddingBottom: 96 }]} keyboardShouldPersistTaps="handled">
        {filtered.length === 0 ? (
          <Text style={s.empty}>No products found</Text>
        ) : filtered.map(p => {
          const inCart = cart.find(i => i.product.id === p.id);
          const remaining = left(p);
          const outOfStock = remaining !== null && remaining <= 0;
          return (
            <View key={p.id} style={[s.productCard, inCart && s.productCardChosen, outOfStock && s.productCardDisabled]}>
              <TouchableOpacity onPress={() => !outOfStock && addToCart(p)} activeOpacity={outOfStock ? 1 : 0.7}
                accessibilityRole="button" accessibilityLabel={`Add ${p.name}`}>
                <ProductPhoto tenantId={tenantId} productId={p.id} name={p.name} hasPhoto={p.hasPhoto} imageUrl={p.imageUrl} />
                <Text style={s.productName} numberOfLines={2}>{p.name}</Text>
                <Text style={s.productPrice}>{fmt(p.unitPrice)}</Text>
                {p.stockLevel != null && (
                  <Text style={[s.productStock, (remaining as number) <= 5 && { color: '#DC2626' }]}>
                    {outOfStock ? 'Out of stock' : p.kind === 'made' ? `Can make: ${remaining}` : `Stock: ${remaining}`}
                  </Text>
                )}
              </TouchableOpacity>
              {/* once chosen, the number can be changed or typed right here */}
              {inCart && (
                <View style={{ marginTop: 8 }}>
                  <QtyStepper qty={inCart.qty} name={p.name} onChange={qty => updateQty(p.id, qty)} />
                </View>
              )}
            </View>
          );
        })}
      </ScrollView>

      {/* Cart Modal */}
      <Modal visible={showCart} animationType="slide" onRequestClose={() => setShowCart(false)}>
        <View style={[s.cartHeader, { paddingTop: 16 + insets.top }]}>
          <Text style={s.cartTitle}>Cart</Text>
          <TouchableOpacity onPress={() => setShowCart(false)}><Text style={s.cartClose}>✕</Text></TouchableOpacity>
        </View>
        <ScrollView style={{ flex: 1, backgroundColor: '#F1F5F9' }}>
          {cart.map((item, i) => (
            <View key={item.product.id} style={[s.cartItem, i > 0 && { marginTop: 8 }]}>
              <View style={{ flex: 1 }}>
                <Text style={s.cartItemName}>{item.product.name}</Text>
                <Text style={s.cartItemPrice}>{fmt(item.price)} each{item.price !== item.product.unitPrice ? `  (usually ${fmt(item.product.unitPrice)})` : ''}</Text>
                {(() => {
                  const next = tiersFor(book, item.product.id, priceGroupId || null).find(t => t.minQuantity > item.qty);
                  return next ? <Text style={s.hint}>Buy {next.minQuantity} or more: {fmt(next.price)} each</Text> : null;
                })()}
              </View>
              <View style={s.qtyRow}>
                <QtyStepper qty={item.qty} name={item.product.name} onChange={qty => updateQty(item.product.id, qty)} />
              </View>
              <Text style={s.cartItemTotal}>{fmt(item.price * item.qty)}</Text>
            </View>
          ))}
          {cart.length > 0 && (
            <View style={s.summaryCard}>
              <View style={s.summaryRow}><Text style={s.summaryLabel}>Subtotal</Text><Text style={s.summaryAmt}>{fmt(subtotal)}</Text></View>
              <View style={s.summaryRow}><Text style={s.summaryLabel}>VAT ({+(vatRate * 100).toFixed(2)}%)</Text><Text style={s.summaryAmt}>{fmt(tax)}</Text></View>
              <View style={[s.summaryRow, s.totalRow]}><Text style={s.totalLabel}>Total</Text><Text style={s.totalAmt}>{fmt(total)}</Text></View>
            </View>
          )}
        </ScrollView>
        {cart.length > 0 && (
          <View style={[s.checkoutBar, { paddingBottom: 16 + insets.bottom }]}>
            <TouchableOpacity style={s.clearBtn} onPress={() => { clearSale(); setShowCart(false); }}>
              <Text style={s.clearBtnTxt}>Clear</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.checkoutBtn} onPress={() => { setShowCart(false); setShowPayment(true); }}>
              <Text style={s.checkoutBtnTxt}>Pay {fmt(total)}</Text>
            </TouchableOpacity>
          </View>
        )}
      </Modal>

      {/* Payment Modal */}
      <Modal visible={showPayment} animationType="slide" onRequestClose={() => setShowPayment(false)}>
        <View style={[s.cartHeader, { paddingTop: 16 + insets.top }]}>
          <Text style={s.cartTitle}>Payment</Text>
          <TouchableOpacity onPress={() => setShowPayment(false)}><Text style={s.cartClose}>✕</Text></TouchableOpacity>
        </View>
        <ScrollView style={{ flex: 1, backgroundColor: '#F1F5F9', padding: 16 }}>
          <View style={s.payTotal}><Text style={s.payTotalLabel}>Total Due</Text><Text style={s.payTotalAmt}>{fmt(total)}</Text></View>

          {book.groups.length > 0 && (
            <>
              <Text style={s.paySection}>Customer type</Text>
              <View style={s.wrap}>
                {[{ id: '', name: 'Standard prices', discountPercent: 0 }, ...book.groups].map(g => (
                  <TouchableOpacity key={g.id || 'standard'} style={[s.methodBtn, s.methodThird, priceGroupId === g.id && s.methodBtnActive]} onPress={() => setPriceGroupId(g.id)}>
                    <Text style={[s.methodTxt, priceGroupId === g.id && s.methodTxtActive]}>{g.name}{g.discountPercent ? ` (${g.discountPercent}% off)` : ''}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </>
          )}

          <View style={s.wrap}>
            {[{ label: 'Walk-in Customer', value: false }, { label: 'B2B Invoice', value: true }].map(o => (
              <TouchableOpacity key={o.label} style={[s.methodBtn, { flex: 1 }, isB2B === o.value && s.methodBtnActive]} onPress={() => setIsB2B(o.value)}>
                <Text style={[s.methodTxt, isB2B === o.value && s.methodTxtActive]}>{o.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {isB2B && (
            <>
              <TextInput style={s.payInput} value={buyerTpin} onChangeText={setBuyerTpin} maxLength={10} keyboardType="number-pad" placeholder={`Buyer ${getLabels().tax_id} (10 characters)`} placeholderTextColor="#94A3B8" />
              <TextInput style={s.payInput} value={buyerName} onChangeText={setBuyerName} placeholder="Company name" placeholderTextColor="#94A3B8" />
            </>
          )}

          <Text style={s.paySection}>Payment Method</Text>
          <View style={s.wrap}>
            {PAYMENT_METHODS.map(m => (
              <TouchableOpacity key={m.value} style={[s.methodBtn, s.methodThird, payMethod === m.value && s.methodBtnActive]} onPress={() => setPayMethod(m.value)}>
                <Text style={[s.methodTxt, payMethod === m.value && s.methodTxtActive]}>{m.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {payMethod === 'card_tap' && tapReady === false && (
            <Text style={s.warn}>No Tap to Pay terminal is set up yet. Set it up in Settings, Integrations, Payment System.</Text>
          )}

          {payMethod === 'cash' && (
            <>
              <Text style={s.paySection}>Cash Received</Text>
              <TextInput
                style={s.payInput}
                value={cashReceived}
                onChangeText={setCashReceived}
                placeholder="0.00"
                keyboardType="decimal-pad"
                placeholderTextColor="#94A3B8"
              />
              {parseFloat(cashReceived || '0') >= total && (
                <View style={s.changeBox}>
                  <Text style={s.changeLabel}>Change</Text>
                  <Text style={s.changeAmt}>{fmt(change)}</Text>
                </View>
              )}
            </>
          )}

          {NEEDS_REF.includes(payMethod) && (
            <>
              <Text style={s.paySection}>Reference / Transaction ID</Text>
              <TextInput style={s.payInput} value={reference} onChangeText={setReference} placeholder="Transaction reference" placeholderTextColor="#94A3B8" />
            </>
          )}
          <TextInput style={[s.payInput, { marginTop: 16, fontSize: 14, fontWeight: '500' }]} value={notes} onChangeText={setNotes} placeholder="Notes (optional)" placeholderTextColor="#94A3B8" />
          <View style={{ height: 32 }} />
        </ScrollView>
        <View style={{ padding: 16, paddingBottom: 16 + insets.bottom, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#E2E8F0' }}>
          <TouchableOpacity style={[s.processBtn, processing && { opacity: 0.5 }]} onPress={processPayment} disabled={processing}>
            <Text style={s.processBtnTxt}>{processing ? 'Processing…' : `Confirm Payment · ${fmt(total)}`}</Text>
          </TouchableOpacity>
        </View>
      </Modal>

      {/* Floating cart button when cart has items and cart modal is not open */}
      {cart.length > 0 && !showCart && !showPayment && (
        <TouchableOpacity style={s.floatingCart} onPress={() => setShowCart(true)} activeOpacity={0.9}>
          <Text style={s.floatingCartCount}>{cartCount}</Text>
          <Text style={s.floatingCartTxt}>View Cart</Text>
          <Text style={s.floatingCartAmt}>{fmt(total)}</Text>
        </TouchableOpacity>
      )}

      <Modal visible={unknownCode !== null} animationType="slide" onRequestClose={() => setUnknownCode(null)}>
        <View style={{ flex: 1, backgroundColor: '#fff' }}>
          <View style={s.unkHead}>
            <View style={{ flex: 1 }}>
              <Text style={s.unkTitle}>No product has this code yet</Text>
              <Text style={s.unkCode}>{unknownCode}</Text>
            </View>
            <TouchableOpacity onPress={() => setUnknownCode(null)}><Ionicons name="close" size={24} color="#17243B" /></TouchableOpacity>
          </View>
          <Text style={s.unkHelp}>Pick the product it is. Choose "Add and remember" and the next scan of this pack finds it at once.</Text>
          <TextInput style={[s.searchInput, { margin: 12 }]} value={pickText} onChangeText={setPickText} placeholder="Type part of the product name" placeholderTextColor="#94A3B8" />
          <ScrollView keyboardShouldPersistTaps="handled">
            {suggest(products, pickText, 12).map(p => (
              <View key={p.id} style={s.unkRow}>
                <View style={{ flex: 1 }}><Text style={s.unkName}>{p.name}</Text><Text style={s.unkSub}>{fmt(p.unitPrice)}{p.sku ? `  ·  ${p.sku}` : ''}</Text></View>
                <TouchableOpacity style={s.unkBtnGhost} onPress={() => addScanned(p, false)}><Text style={s.unkBtnGhostTxt}>Add</Text></TouchableOpacity>
                <TouchableOpacity style={s.unkBtn} onPress={() => addScanned(p, true)}><Text style={s.unkBtnTxt}>Add and remember</Text></TouchableOpacity>
              </View>
            ))}
            {pickText.trim().length > 0 && suggest(products, pickText, 12).length === 0 && <Text style={s.empty}>No product matches that.</Text>}
          </ScrollView>
        </View>
      </Modal>

      <BarcodeScannerModal
        visible={showScanner}
        onClose={() => setShowScanner(false)}
        onScanned={handleBarcodeScanned}
      />
    </View>
  );
}

const s = StyleSheet.create({
  unkHead: { flexDirection: 'row', alignItems: 'center', padding: 16, paddingTop: Platform.OS === 'ios' ? 52 : 20, borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
  unkTitle: { fontSize: 16, fontWeight: '800', color: '#17243B' },
  unkCode: { fontSize: 13, color: '#64748B', marginTop: 2 },
  unkHelp: { fontSize: 13, color: '#334155', padding: 14, paddingBottom: 0, lineHeight: 19 },
  unkRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  unkName: { fontSize: 14, fontWeight: '700', color: '#17243B' },
  unkSub: { fontSize: 12, color: '#64748B', marginTop: 2 },
  unkBtnGhost: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: 8, borderWidth: 1, borderColor: '#CBD5E1' },
  unkBtnGhostTxt: { fontSize: 12, fontWeight: '700', color: '#334155' },
  unkBtn: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: 8, backgroundColor: NAVY },
  unkBtnTxt: { fontSize: 12, fontWeight: '700', color: '#fff' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  empty: { color: '#94A3B8', textAlign: 'center', padding: 40, fontSize: 14 },

  searchBar: { flexDirection: 'row', paddingHorizontal: 12, paddingVertical: 10, gap: 10, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
  searchInput: { flex: 1, backgroundColor: '#F1F5F9', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10, fontSize: 14, color: '#17243B' },
  scanBtn: { width: 42, height: 42, borderRadius: 10, backgroundColor: NAVY, alignItems: 'center', justifyContent: 'center' },
  cartBtn: { backgroundColor: NAVY, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, alignItems: 'center' },
  cartBtnTxt: { color: '#fff', fontSize: 12, fontWeight: '600' },
  cartBtnAmt: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },

  catScroll: { flexGrow: 0, height: 48, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
  catChip: { height: 32, paddingHorizontal: 14, borderRadius: 16, borderWidth: 1, borderColor: '#CBD5E1', justifyContent: 'center', alignSelf: 'center' },
  catChipActive: { backgroundColor: NAVY, borderColor: NAVY },
  catChipTxt: { fontSize: 13, color: '#334155', fontWeight: '500' },
  catChipTxtActive: { color: '#fff', fontWeight: '700' },

  grid: { flexDirection: 'row', flexWrap: 'wrap', padding: 8, gap: 8 },
  productCard: { width: '47%', alignSelf: 'flex-start', backgroundColor: '#fff', borderRadius: 12, padding: 14, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 4, elevation: 2 },
  productCardDisabled: { opacity: 0.5 },
  productCardChosen: { borderWidth: 2, borderColor: NAVY, padding: 12 },
  productIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#EEF2FF', justifyContent: 'center', alignItems: 'center', marginBottom: 8 },
  productIconTxt: { fontSize: 18, fontWeight: '700', color: '#1565C0' },
  productName: { fontSize: 13, fontWeight: '600', color: '#17243B', marginBottom: 4 },
  productPrice: { fontSize: 15, fontWeight: '800', color: NAVY },
  productStock: { fontSize: 11, color: '#64748B', marginTop: 3 },
  inCartBadge: { position: 'absolute', top: 8, right: 8, width: 22, height: 22, borderRadius: 11, backgroundColor: GOLD, justifyContent: 'center', alignItems: 'center' },
  inCartTxt: { fontSize: 11, fontWeight: '800', color: '#fff' },

  cartHeader: { flexDirection: 'row', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: '#E2E8F0', backgroundColor: '#fff' },
  cartTitle: { flex: 1, fontSize: 18, fontWeight: '700', color: NAVY },
  cartClose: { fontSize: 20, color: '#64748B', padding: 4 },

  cartItem: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 12, padding: 14, marginHorizontal: 16 },
  cartItemName: { fontSize: 14, fontWeight: '600', color: '#17243B' },
  cartItemPrice: { fontSize: 12, color: '#64748B', marginTop: 2 },
  cartItemTotal: { fontSize: 14, fontWeight: '700', color: NAVY, marginLeft: 10 },
  qtyRow: { width: 138, marginHorizontal: 10 },
  qtyBtn: { width: 30, height: 30, borderRadius: 15, borderWidth: 1, borderColor: '#CBD5E1', justifyContent: 'center', alignItems: 'center' },
  qtyBtnTxt: { fontSize: 18, color: NAVY, lineHeight: 22 },
  qtyTxt: { fontSize: 16, fontWeight: '700', color: '#17243B', minWidth: 20, textAlign: 'center' },

  summaryCard: { backgroundColor: '#fff', borderRadius: 12, marginHorizontal: 16, marginTop: 16, padding: 16 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  summaryLabel: { fontSize: 14, color: '#64748B' },
  summaryAmt: { fontSize: 14, color: '#17243B', fontWeight: '600' },
  totalRow: { borderTopWidth: 1, borderTopColor: '#E2E8F0', marginTop: 6, paddingTop: 12 },
  totalLabel: { fontSize: 16, fontWeight: '800', color: NAVY },
  totalAmt: { fontSize: 18, fontWeight: '900', color: NAVY },

  checkoutBar: { flexDirection: 'row', padding: 16, gap: 12, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#E2E8F0' },
  clearBtn: { paddingVertical: 14, paddingHorizontal: 20, borderRadius: 12, borderWidth: 1, borderColor: '#E2E8F0' },
  clearBtnTxt: { fontSize: 14, color: '#64748B', fontWeight: '600' },
  checkoutBtn: { flex: 1, backgroundColor: NAVY, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  checkoutBtnTxt: { color: '#fff', fontSize: 16, fontWeight: '800' },

  payTotal: { backgroundColor: NAVY, borderRadius: 16, padding: 20, alignItems: 'center', marginBottom: 20 },
  payTotalLabel: { color: 'rgba(255,255,255,0.7)', fontSize: 14 },
  payTotalAmt: { color: '#fff', fontSize: 32, fontWeight: '900', marginTop: 4 },
  paySection: { fontSize: 13, fontWeight: '700', color: '#334155', marginBottom: 10 },
  payInput: { backgroundColor: '#fff', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 14, fontSize: 18, fontWeight: '700', color: '#17243B', borderWidth: 1, borderColor: '#E2E8F0', marginBottom: 16 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  methodThird: { flexGrow: 1, flexBasis: '30%' },
  hint: { fontSize: 11, color: NAVY, marginTop: 2 },
  warn: { fontSize: 12, color: '#92400E', backgroundColor: '#FFFBEB', borderColor: '#FCD34D', borderWidth: 1, borderRadius: 10, padding: 10, marginBottom: 16 },
  methodBtn: { paddingVertical: 12, borderRadius: 10, borderWidth: 1, borderColor: '#CBD5E1', alignItems: 'center' },
  methodBtnActive: { backgroundColor: NAVY, borderColor: NAVY },
  methodTxt: { fontSize: 13, color: '#334155', fontWeight: '600' },
  methodTxtActive: { color: '#fff' },
  changeBox: { backgroundColor: '#DCFCE7', borderRadius: 12, padding: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  changeLabel: { fontSize: 15, fontWeight: '700', color: GREEN },
  changeAmt: { fontSize: 22, fontWeight: '900', color: GREEN },

  processBtn: { backgroundColor: GREEN, borderRadius: 14, paddingVertical: 16, alignItems: 'center' },
  processBtnTxt: { color: '#fff', fontSize: 16, fontWeight: '800' },

  floatingCart: { position: 'absolute', bottom: 20, left: 16, right: 16, backgroundColor: NAVY, borderRadius: 16, flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 20, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 10, elevation: 10 },
  floatingCartCount: { backgroundColor: GOLD, borderRadius: 12, width: 26, height: 26, textAlign: 'center', lineHeight: 26, fontSize: 13, fontWeight: '800', color: '#fff', marginRight: 10 },
  floatingCartTxt: { flex: 1, color: '#fff', fontSize: 16, fontWeight: '700' },
  floatingCartAmt: { color: '#FFFFFF', fontSize: 16, fontWeight: '900' },

  receiptCard: { backgroundColor: '#fff', borderRadius: 20, margin: 16, marginTop: 32, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 10, elevation: 5 },
  coBlock: { alignItems: 'center', paddingBottom: 12, marginBottom: 10, borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
  coLogo: { width: 120, height: 48, marginBottom: 6 },
  coName: { fontSize: 15, fontWeight: '700', color: '#17243B', textAlign: 'center' },
  coLine: { fontSize: 11, color: '#64748B', textAlign: 'center', marginTop: 1 },
  receiptHeader: { backgroundColor: GREEN, padding: 28, alignItems: 'center' },
  receiptTick: { fontSize: 36, color: '#fff' },
  receiptTitle: { fontSize: 18, fontWeight: '700', color: '#fff', marginTop: 8 },
  receiptNum: { fontSize: 13, color: 'rgba(255,255,255,0.8)', marginTop: 4 },
  receiptBody: { padding: 20 },
  receiptRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  receiptItem: { fontSize: 13, color: '#334155' },
  receiptLabel: { fontSize: 13, color: '#64748B' },
  receiptAmt: { fontSize: 13, fontWeight: '600', color: '#17243B' },
  receiptTotal: { fontSize: 16, fontWeight: '800', color: NAVY },
  divider: { height: 1, backgroundColor: '#E2E8F0', marginVertical: 10 },
  newSaleBtn: { backgroundColor: NAVY, borderRadius: 14, margin: 16, paddingVertical: 16, alignItems: 'center' },
  newSaleTxt: { color: '#fff', fontSize: 16, fontWeight: '800' },
});
