// The maker fills in what they offer (docs/flow-2.md, step 4).
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../api/client.js';
import { useApiData } from '../../hooks/useApiData.js';
import Field from '../../components/ui/Field.jsx';
import { ErrorState, Notice } from '../../components/ui/States.jsx';
import { FormPageSkeleton } from '../../components/ui/Skeleton.jsx';
import { CATEGORY_LABELS, LANGUAGE_LABELS, PRICE_LEVEL_LABELS, rateLabel } from '../../utils/format.js';

const MAX_PHOTO_MB = 10; // same as server/src/services/photoUploads.js
const focusFirstError = () => requestAnimationFrame(() => document.querySelector('[aria-invalid="true"], .field-has-error input')?.focus());
const asText = (value) => (value === null || value === undefined ? '' : String(value));

const toForm = (listing) => ({
  categories: listing.categories,
  scale_from: asText(listing.scaleFrom),
  scale_to: asText(listing.scaleTo),
  materials: listing.materials.join(', '),
  lead_time_days: asText(listing.leadTimeDays),
  offers_express: listing.offersExpress,
  price_level: asText(listing.priceLevel),
  min_order_eur: listing.minOrderCents === null ? '' : String(listing.minOrderCents / 100),
  languages: listing.languages,
});

// A group of checkboxes with one error message
function CheckboxGroup({ legend, optional, options, chosen, onChange, error }) {
  const toggle = (value) => onChange(chosen.includes(value) ? chosen.filter((x) => x !== value) : [...chosen, value]);
  return (
    <fieldset className={`field${error ? ' field-has-error' : ''}`}>
      <legend className="field-label">
        {legend}
        {optional && <span className="field-optional"> (optional)</span>}
      </legend>
      <div className="choice-row">
        {Object.entries(options).map(([value, label]) => (
          <label key={value} className="choice">
            <input type="checkbox" checked={chosen.includes(value)} onChange={() => toggle(value)} />
            {label}
          </label>
        ))}
      </div>
      {error && <p className="field-error">{error}</p>}
    </fieldset>
  );
}

function ListingForm({ listing }) {
  const [values, setValues] = useState(() => toForm(listing));
  const [errors, setErrors] = useState({});
  const [notice, setNotice] = useState(null);
  const [saving, setSaving] = useState(false);
  const set = (name, value) => {
    setValues((previous) => ({ ...previous, [name]: value }));
    setNotice(null); // "saved" is no longer true once something changes
  };
  const change = (name) => (event) => set(name, event.target.value);

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setErrors({});
    setNotice(null);
    try {
      // The API checks every field; its messages appear under the same fields
      const json = { ...values, materials: values.materials.split(',') };
      const { listing: saved } = await api('/api/maker/listing', { method: 'PUT', json });
      setValues(toForm(saved));
      setNotice({ kind: 'info', text: 'Your listing is saved.' });
    } catch (error) {
      setErrors(error.fields ?? {});
      setNotice({ kind: 'error', text: error.message });
      focusFirstError();
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="form card" onSubmit={submit} noValidate>
      <CheckboxGroup legend="Types of model" options={CATEGORY_LABELS} chosen={values.categories} onChange={(v) => set('categories', v)} error={errors.categories} />
      <div className="form-row">
        <Field label="Scale from" hint="1 : …, e.g. 50" error={errors.scale_from}>
          {(props) => <input {...props} type="text" inputMode="numeric" value={values.scale_from} onChange={change('scale_from')} />}
        </Field>
        <Field label="Scale to" hint="1 : …, e.g. 1000" error={errors.scale_to}>
          {(props) => <input {...props} type="text" inputMode="numeric" value={values.scale_to} onChange={change('scale_to')} />}
        </Field>
      </div>
      <Field label="Materials" optional hint="Separate them with commas, e.g. White resin, Greyboard." error={errors.materials}>
        {(props) => <textarea {...props} rows={2} value={values.materials} onChange={change('materials')} />}
      </Field>
      <div className="form-row">
        <Field label="Typical lead time in days" optional error={errors.lead_time_days}>
          {(props) => <input {...props} type="text" inputMode="numeric" value={values.lead_time_days} onChange={change('lead_time_days')} />}
        </Field>
        <Field label="Minimum order (€)" optional hint="You only get requests whose budget reaches it." error={errors.min_order_eur}>
          {(props) => <input {...props} type="text" inputMode="numeric" value={values.min_order_eur} onChange={change('min_order_eur')} />}
        </Field>
      </div>
      <Field label="Price level" optional error={errors.price_level}>
        {(props) => (
          <select {...props} value={values.price_level} onChange={change('price_level')}>
            <option value="">Not given</option>
            {Object.entries(PRICE_LEVEL_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        )}
      </Field>
      <label className="choice">
        <input type="checkbox" checked={values.offers_express} onChange={(event) => set('offers_express', event.target.checked)} />
        We offer express orders
      </label>
      <CheckboxGroup legend="Languages" optional options={LANGUAGE_LABELS} chosen={values.languages} onChange={(v) => set('languages', v)} error={errors.languages} />
      {notice && <Notice kind={notice.kind}>{notice.text}</Notice>}
      <button className="button button-primary" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save listing'}</button>
    </form>
  );
}

function Photos({ listing, onChanged }) {
  const [file, setFile] = useState(null);
  const [caption, setCaption] = useState('');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [busy, setBusy] = useState(null); // 'upload' or the id of the photo being deleted
  const inputRef = useRef(null);
  const { photos, photoLimit } = listing;

  async function upload(event) {
    event.preventDefault();
    setFormError(null);
    if (!file) return setErrors({ photo: 'Choose a photo.' });
    if (file.size > MAX_PHOTO_MB * 1024 * 1024) return setErrors({ photo: `The photo is larger than ${MAX_PHOTO_MB} MB.` });
    setErrors({});
    setBusy('upload');
    const form = new FormData();
    form.append('photo', file);
    form.append('caption', caption);
    try {
      await api('/api/maker/listing/photos', { method: 'POST', form });
      setFile(null);
      setCaption('');
      inputRef.current.value = '';
      await onChanged();
    } catch (error) {
      setErrors(error.fields ?? {});
      setFormError(error.fields ? null : error.message); // e.g. the Free limit
    } finally {
      setBusy(null);
    }
  }

  async function remove(photo) {
    setBusy(photo.id);
    setFormError(null);
    try {
      await api(`/api/maker/listing/photos/${photo.id}`, { method: 'DELETE' });
    } catch (error) {
      if (error.status !== 404) setFormError(error.message); // 404 = already deleted in another tab
    }
    await onChanged();
    setBusy(null);
  }

  return (
    <>
      <h2 className="section-heading">
        Photos <span className="muted">({photos.length}{photoLimit ? ` of ${photoLimit}` : ''})</span>
      </h2>
      {photos.length === 0 && <p className="muted">No photos yet. Show finished architecture models: architects look at these first.</p>}
      {photos.some((photo) => !photo.shown) && (
        <Notice>Free listings show {photoLimit} photos. The others are kept and come back with Pro.</Notice>
      )}
      {photos.length > 0 && (
        <ul className="photo-grid">
          {photos.map((photo, i) => (
            <li key={photo.id}>
              <img src={`/api/makers/${listing.slug}/photos/${photo.id}`} alt={photo.caption ?? `Photo ${i + 1}`} width="800" height="600" loading="lazy" decoding="async" />
              {photo.caption && <p className="list-meta">{photo.caption}</p>}
              {!photo.shown && <p><span className="badge">Not shown on Free</span></p>}
              <button type="button" className="link-button" onClick={() => remove(photo)} disabled={busy !== null}>
                {busy === photo.id ? 'Deleting…' : <>Delete<span className="visually-hidden"> {photo.caption ?? `photo ${i + 1}`}</span></>}
              </button>
            </li>
          ))}
        </ul>
      )}
      <form className="form card photo-form" onSubmit={upload} noValidate>
        {formError && <Notice kind="error">{formError}</Notice>}
        <Field label="Add a photo" hint={`JPG, PNG or WebP, up to ${MAX_PHOTO_MB} MB.`} error={errors.photo}>
          {(props) => <input {...props} ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setFile(event.target.files[0] ?? null)} />}
        </Field>
        <Field label="Caption" optional error={errors.caption}>
          {(props) => <input {...props} type="text" maxLength={120} placeholder="School in Leipzig, 1:200, greyboard" value={caption} onChange={(event) => setCaption(event.target.value)} />}
        </Field>
        <button className="button button-secondary" type="submit" disabled={busy !== null}>{busy === 'upload' ? 'Uploading…' : 'Add photo'}</button>
      </form>
    </>
  );
}

export default function ListingPage() {
  const { error, data, reload } = useApiData('/api/maker/listing');
  const [listing, setListing] = useState(null);
  useEffect(() => {
    if (data) setListing(data.listing);
  }, [data]);

  if (error && !listing) {
    return (
      <section className="page container page-medium">
        <ErrorState error={error} title="Your listing could not load" onRetry={reload} level={1} />
      </section>
    );
  }
  if (!listing) return <FormPageSkeleton label="Loading your listing…" />;

  return (
    <section className="page container page-medium appear">
      <h1 className="page-title">My listing</h1>
      <p className="page-intro">
        {rateLabel(listing.responseRate)}. Answering or declining within 48 hours keeps it high.
      </p>
      <div className="card">
        <h2 className="card-title">{listing.name}</h2>
        <p className="wrap-anywhere">{listing.city}{listing.website ? ` · ${listing.website}` : ''}</p>
        <p className="list-meta">We checked your claim against the name, city and website, so they can't be changed here.</p>
        <p className="list-meta"><Link to={`/makers/${listing.slug}`}>View your company page</Link></p>
      </div>
      <h2 className="section-heading">What you offer</h2>
      <ListingForm listing={listing} />
      {error && <ErrorState error={error} title="Your photos could not reload" onRetry={reload} />}
      <Photos listing={listing} onChanged={reload} />
    </section>
  );
}
