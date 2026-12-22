// Step 2 of Flow 1: the architect fills in the request and picks 1–5 makers.
// The browser checks the obvious mistakes; the API checks everything again
// (rules 2–5) and its messages appear under the same fields.
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { api } from '../../api/client.js';
import DraftWithAi from '../../components/quotes/DraftWithAi.jsx';
import Field from '../../components/ui/Field.jsx';
import { Notice } from '../../components/ui/States.jsx';
import { Loading, MakerChoicesShape } from '../../components/ui/Skeleton.jsx';
import { BUDGET_LABELS, CATEGORY_LABELS, DELIVERY_LABELS, scaleLabel, scaleRange, todayInBerlin } from '../../utils/format.js';

const MAX_MAKERS = 5;
const MAX_FILE_MB = 50;
const MAX_TEXT = 500;
const FILE_TYPES = ['stl', 'obj', '3mf'];

const EMPTY = {
  category: '',
  scale: '',
  deadline: '',
  budget_range: '',
  delivery_method: 'ship',
  material_colour: '',
  approximate_size: '',
  notes: '',
};

const validScale = (value) => /^\d{1,5}$/.test(value) && Number(value) >= 1 && Number(value) <= 10000;

function checkForm(values, file, makerIds) {
  const errors = {};
  if (!file) errors.file = 'Upload your 3D file (STL, OBJ or 3MF).';
  else if (!FILE_TYPES.includes(file.name.split('.').pop().toLowerCase())) {
    errors.file = `"${file.name}" is not an STL, OBJ or 3MF file. Export the model in one of these formats.`;
  } else if (file.size === 0) errors.file = `"${file.name}" is empty. Upload the file again.`;
  else if (file.size > MAX_FILE_MB * 1024 * 1024) errors.file = `The file is larger than ${MAX_FILE_MB} MB. Export a lighter version of the model.`;
  if (!values.category) errors.category = 'Choose the type of model.';
  if (!validScale(values.scale)) errors.scale = 'Enter the scale as a number from 1 to 10000, e.g. 200 for 1:200.';
  if (!values.deadline) errors.deadline = 'Choose the date you need the model by.';
  else if (values.deadline <= todayInBerlin()) errors.deadline = 'Choose a date after today. Makers need at least 3 working days.';
  if (!values.budget_range) errors.budget_range = 'Choose a budget range.';
  for (const name of ['material_colour', 'approximate_size', 'notes']) {
    if (values[name].length > MAX_TEXT) errors[name] = `Use at most ${MAX_TEXT} characters.`;
  }
  if (makerIds.length === 0) errors.makers = 'Choose at least one maker.';
  if (makerIds.length > MAX_MAKERS) errors.makers = `Choose at most ${MAX_MAKERS} makers.`;
  return errors;
}

// Keyboard and screen-reader users land on the first field to fix (after React has drawn the errors)
const focusFirstError = () => requestAnimationFrame(() => document.querySelector('[aria-invalid="true"]')?.focus());

export default function NewRequestPage() {
  const navigate = useNavigate();
  const [values, setValues] = useState(EMPTY);
  const [file, setFile] = useState(null);
  const [makerIds, setMakerIds] = useState([]);
  const [makers, setMakers] = useState({ state: 'idle', list: [], error: null }); // idle | loading | ready | error
  const [makersReload, setMakersReload] = useState(0);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [sending, setSending] = useState(false);

  const change = (name) => (event) => setValues({ ...values, [name]: event.target.value });

  // "Draft with AI": only the notes change, and only after "Use this draft"
  const applyDraft = (description) => setValues((current) => ({ ...current, notes: description }));
  const showDraftErrors = (fields) => {
    setErrors(fields);
    if (Object.keys(fields).length) focusFirstError();
  };

  // Matching makers depend on the type of model, the scale and the budget (rule 5)
  const canLoadMakers = values.category !== '' && validScale(values.scale);
  useEffect(() => {
    if (!canLoadMakers) {
      setMakers({ state: 'idle', list: [], error: null });
      return undefined;
    }
    let cancelled = false;
    setMakers((previous) => ({ ...previous, state: 'loading', error: null }));
    const timer = setTimeout(async () => {
      try {
        const { makers: list } = await api(`/api/makers?category=${values.category}&scale=${values.scale}&budget=${values.budget_range}`);
        if (cancelled) return;
        setMakers({ state: 'ready', list, error: null });
        setMakerIds((chosen) => chosen.filter((id) => list.some((maker) => maker.id === id)));
      } catch (error) {
        if (!cancelled) setMakers({ state: 'error', list: [], error });
      }
    }, 300); // wait until typing stops
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [canLoadMakers, values.category, values.scale, values.budget_range, makersReload]);

  const toggleMaker = (id) =>
    setMakerIds((chosen) => (chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id]));

  async function submit(event) {
    event.preventDefault();
    const found = checkForm(values, file, makerIds);
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length) {
      setFormError('Please check the highlighted fields.');
      focusFirstError();
      return;
    }

    const form = new FormData();
    for (const [name, value] of Object.entries(values)) form.append(name, value);
    form.append('makerIds', makerIds.join(','));
    form.append('file', file);

    setSending(true);
    try {
      const { id } = await api('/api/requests', { method: 'POST', form });
      navigate(`/requests/${id}`, { state: { sentTo: makerIds.length } });
    } catch (error) {
      setErrors(error.fields ?? {});
      if (error.fields?.makers) setMakersReload((n) => n + 1); // a maker is no longer available: refresh the list
      focusFirstError();
      setFormError(error.message); // e.g. "Please check the highlighted fields." or the daily limit
      setSending(false);
    }
  }

  const chosenCount = makerIds.length;

  return (
    <section className="page container page-medium">
      <h1 className="page-title">New quote request</h1>
      <p className="page-intro">One request goes to up to 5 makers. They reply with a price and a delivery date.</p>

      <form className="form card" onSubmit={submit} noValidate>
        {formError && <Notice kind="error">{formError}</Notice>}

        <Field label="3D file" hint={`STL, OBJ or 3MF, up to ${MAX_FILE_MB} MB. Only the makers you choose can download it.`} error={errors.file}>
          {(props) => (
            <input {...props} type="file" accept=".stl,.obj,.3mf" onChange={(event) => setFile(event.target.files[0] ?? null)} />
          )}
        </Field>

        <div className="form-row">
          <Field label="Type of model" error={errors.category}>
            {(props) => (
              <select {...props} value={values.category} onChange={change('category')}>
                <option value="">Choose…</option>
                {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Scale" hint="1 : …" error={errors.scale}>
            {(props) => (
              <input {...props} type="text" inputMode="numeric" placeholder="200" value={values.scale} onChange={change('scale')} />
            )}
          </Field>
        </div>

        <div className="form-row">
          <Field label="Needed by" hint="At least 3 working days from today." error={errors.deadline}>
            {(props) => <input {...props} type="date" min={todayInBerlin()} value={values.deadline} onChange={change('deadline')} />}
          </Field>
          <Field label="Budget" error={errors.budget_range}>
            {(props) => (
              <select {...props} value={values.budget_range} onChange={change('budget_range')}>
                <option value="">Choose…</option>
                {Object.entries(BUDGET_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            )}
          </Field>
        </div>

        <fieldset className="field">
          <legend className="field-label">Delivery</legend>
          <div className="choice-row">
            {Object.entries(DELIVERY_LABELS).map(([value, label]) => (
              <label key={value} className="choice">
                <input type="radio" name="delivery_method" value={value} checked={values.delivery_method === value} onChange={change('delivery_method')} />
                {label}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="form-row">
          <Field label="Material and colour" optional error={errors.material_colour}>
            {(props) => <input {...props} type="text" placeholder="White resin" maxLength={MAX_TEXT} value={values.material_colour} onChange={change('material_colour')} />}
          </Field>
          <Field label="Approximate size" optional error={errors.approximate_size}>
            {(props) => <input {...props} type="text" placeholder="40 × 40 cm" maxLength={MAX_TEXT} value={values.approximate_size} onChange={change('approximate_size')} />}
          </Field>
        </div>

        <Field label="Notes for the makers" optional hint="Rough notes are fine. You can turn them into a clearer draft below." error={errors.notes}>
          {(props) => <textarea {...props} rows={3} maxLength={MAX_TEXT} value={values.notes} onChange={change('notes')} />}
        </Field>
        <DraftWithAi values={values} onApply={applyDraft} onFieldErrors={showDraftErrors} />

        <fieldset className={`field${errors.makers ? ' field-has-error' : ''}`} aria-describedby="makers-hint">
          <legend className="field-label">Makers</legend>
          <p className="field-hint" id="makers-hint">
            {canLoadMakers
              ? `Makers that offer ${CATEGORY_LABELS[values.category]} at ${scaleLabel(values.scale)}${values.budget_range ? ` for ${BUDGET_LABELS[values.budget_range]}` : ''}. ${chosenCount} of ${MAX_MAKERS} chosen.`
              : 'Choose the type of model and the scale first to see matching makers.'}
          </p>
          {makers.state === 'loading' && (
            <Loading label="Finding matching makers…"><MakerChoicesShape rows={makers.list.length || 2} /></Loading>
          )}
          {makers.state === 'error' && (
            <Notice kind="error">
              {makers.error.message}{' '}
              <button type="button" className="link-button" onClick={() => setMakersReload((n) => n + 1)}>Try again</button>
            </Notice>
          )}
          {makers.state === 'ready' && makers.list.length === 0 && (
            // Also true when a Free maker is hidden because it reached its monthly limit (rule 7)
            <Notice>No makers are available for {CATEGORY_LABELS[values.category]} at {scaleLabel(values.scale)}{values.budget_range ? ' in this budget' : ''} right now. Try another scale, budget or type of model.</Notice>
          )}
          {makers.state === 'ready' && makers.list.length > 0 && (
            <ul className="maker-choices appear">
              {makers.list.map((maker) => {
                const checked = makerIds.includes(maker.id);
                return (
                  <li key={maker.id}>
                    <label className={`maker-choice${checked ? ' is-checked' : ''}`}>
                      <input type="checkbox" checked={checked} disabled={!checked && chosenCount >= MAX_MAKERS} onChange={() => toggleMaker(maker.id)} />
                      <span>
                        <span className="maker-name">
                          {maker.name} {maker.verified && <span className="badge badge-strong">Verified</span>}
                        </span>
                        <span className="list-meta">
                          {maker.city}
                          {scaleRange(maker) ? ` · ${scaleRange(maker)}` : ''}
                          {maker.leadTimeDays ? ` · usually ${maker.leadTimeDays} days` : ''}
                          {maker.offersExpress ? ' · express' : ''}
                        </span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
          {errors.makers && <p className="field-error">{errors.makers}</p>}
        </fieldset>

        <button className="button button-primary" type="submit" disabled={sending}>
          {sending ? 'Sending your request…' : `Send request${chosenCount ? ` to ${chosenCount} maker${chosenCount > 1 ? 's' : ''}` : ''}`}
        </button>
      </form>
    </section>
  );
}
