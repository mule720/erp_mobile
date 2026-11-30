// Correct the stock of one product in one warehouse. The server records the quantity that is there now (not an amount
// to add or take away), so that is what the form asks for.
import React, { useEffect, useState } from 'react';
import { Alert, Text } from 'react-native';
import { act, gql } from '../api/graphql';
import FormModal from './FormModal';
import PickField from './PickField';
import { Field } from './Field';

export default function StockAdjustForm({ product, visible, onClose, onDone }: {
  product: { id: string; name: string } | null; visible: boolean; onClose: () => void; onDone: () => void;
}) {
  const [warehouses, setWarehouses] = useState<{ id: string; name: string }[]>([]);
  const [warehouseId, setWarehouseId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setQuantity(''); setNotes('');
    gql<any>(`{ supplyChainWarehouses }`).then(d => {
      const all = (d?.supplyChainWarehouses || []).filter((w: any) => w.isActive !== false);
      setWarehouses(all);
      setWarehouseId(all.length === 1 ? all[0].id : '');
    }).catch((e: any) => Alert.alert('Could not read the warehouses', e.message));
  }, [visible]);

  const save = async () => {
    const count = Number(quantity);
    if (!warehouseId) { Alert.alert('Choose the warehouse', 'Say which warehouse you counted.'); return; }
    if (!quantity.trim() || !Number.isInteger(count) || count < 0) { Alert.alert('Check the quantity', 'Enter the whole number that is there now.'); return; }
    setSaving(true);
    try {
      await act(`mutation($p:UUID!,$d:GenericScalar!){adjustSupplyChainStock(productId:$p,inputJson:$d)}`,
        { p: product?.id, d: { warehouseId, quantityOnHand: count, notes } });
      onDone();
    } catch (e: any) { Alert.alert('Stock not changed', e.message); } finally { setSaving(false); }
  };

  return (
    <FormModal visible={visible} title="Adjust Stock" onClose={onClose} onSubmit={save} submitting={saving} submitLabel="Save">
      <Text style={{ fontSize: 13, color: '#475569', marginBottom: 12 }}>{product?.name}: enter the quantity that is in the warehouse now. It replaces the recorded quantity.</Text>
      <PickField label="Warehouse" value={warehouseId} items={warehouses} onPick={setWarehouseId} />
      <Field label="Quantity there now" value={quantity} onChangeText={setQuantity} keyboardType="numeric" required />
      <Field label="Reason" value={notes} onChangeText={setNotes} multiline placeholder="Why is it different?" />
    </FormModal>
  );
}
