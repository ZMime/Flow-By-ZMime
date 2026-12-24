import { fieldTypes, formReady, type Contact } from "../../packages/engine";
export function FormBuilder({
  form,
  change,
}: {
  form: Contact;
  change: (next: Contact) => void;
}) {
  const fields = form.fields;
  const patch = (index: number, data: Partial<Contact["fields"][number]>) =>
    change({
      ...form,
      fields: fields.map((field, i) =>
        index === i
          ? { ...field, ...data }
          : field.whenChecked === index &&
              ((data.type && data.type !== "checkbox") ||
                data.whenChecked !== undefined)
            ? { ...field, whenChecked: undefined }
            : field,
      ),
    });
  return (
    <div className="stack">
      <label>
        <input
          type="checkbox"
          checked={!!form.turnstile}
          onChange={(e) =>
            change({ ...form, turnstile: e.target.checked || undefined })
          }
        />{" "}
        Require Cloudflare Turnstile
      </label>
      <small>
        Opens a separate form with a JavaScript security check on your mapped
        website domain. Configure both public form keys before publishing.
      </small>
      <details>
        <summary>Replace with a preset</summary>
        <small>
          This replaces all form settings. Undo restores the previous form.
        </small>
        <button
          type="button"
          onClick={() =>
            change({
              title: "Newsletter signup",
              turnstile: form.turnstile,
              submit: "Request signup",
              success: "Thank you. We received your signup request.",
              consent: "I agree to receive newsletters by email.",
              fields: [{ label: "Email", type: "email", required: true }],
            })
          }
        >
          Newsletter signup
        </button>
        <button
          type="button"
          onClick={() =>
            change({
              title: "Request a quote",
              turnstile: form.turnstile,
              submit: "Request quote",
              success: "Thank you. Your request has been received.",
              consent: "I agree to be contacted about this request.",
              fields: [
                {
                  label: "Name",
                  type: "text",
                  purpose: "name",
                  required: true,
                },
                { label: "Work email", type: "email", required: true },
                {
                  label: "Company",
                  type: "text",
                  purpose: "organization",
                  required: false,
                },
                { label: "Project brief", type: "textarea", required: true },
              ],
            })
          }
        >
          Lead enquiry
        </button>
      </details>
      <label>
        Form title
        <input
          maxLength={80}
          value={form.title}
          onChange={(e) => change({ ...form, title: e.target.value })}
        />
      </label>
      {fields.map((field, i) => (
        <fieldset key={i}>
          <legend>Field {i + 1}</legend>
          <label>
            Label
            <input
              maxLength={80}
              value={field.label}
              onChange={(e) => patch(i, { label: e.target.value })}
            />
          </label>
          <label>
            Type
            <select
              value={field.type}
              onChange={(e) => {
                const type = e.target.value as typeof field.type;
                patch(i, {
                  type,
                  purpose: undefined,
                  options:
                    type === "select" || type === "radio"
                      ? (field.options ?? ["First", "Second"])
                      : undefined,
                });
              }}
            >
              {fieldTypes.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <label>
            Help text
            <input
              value={field.hint ?? ""}
              maxLength={240}
              onChange={(e) => patch(i, { hint: e.target.value || undefined })}
            />
          </label>
          {field.type === "text" && (
            <label>
              Autofill purpose
              <select
                value={field.purpose ?? ""}
                onChange={(e) =>
                  patch(i, {
                    purpose: (e.target.value ||
                      undefined) as typeof field.purpose,
                  })
                }
              >
                <option value="">Unspecified</option>
                <option value="name">Full name</option>
                <option value="given-name">Given name</option>
                <option value="family-name">Family name</option>
                <option value="organization">Organization</option>
                <option value="postal-code">Postal code</option>
              </select>
            </label>
          )}
          {field.options && (
            <label>
              Choices (one per line)
              <textarea
                rows={4}
                value={field.options.join("\n")}
                onChange={(e) =>
                  patch(i, {
                    options: e.target.value
                      .split("\n")
                      .slice(0, 12)
                      .map((v) => v.slice(0, 80)),
                  })
                }
              />
              <small>
                Use 2 to 12 distinct choices of up to 80 characters each.
              </small>
            </label>
          )}
          <label>
            <input
              type="checkbox"
              checked={field.required}
              onChange={(e) => patch(i, { required: e.target.checked })}
            />{" "}
            Required
          </label>
          {fields
            .slice(0, i)
            .some(
              (f) => f.type === "checkbox" && f.whenChecked === undefined,
            ) && (
            <label>
              Show field
              <select
                value={field.whenChecked ?? ""}
                onChange={(e) =>
                  patch(i, {
                    whenChecked:
                      e.target.value === ""
                        ? undefined
                        : Number(e.target.value),
                  })
                }
              >
                <option value="">Always</option>
                {fields.slice(0, i).map((f, k) =>
                  f.type === "checkbox" && f.whenChecked === undefined ? (
                    <option key={k} value={k}>
                      When {f.label || "field " + (k + 1)} is checked
                    </option>
                  ) : null,
                )}
              </select>
            </label>
          )}
          <button
            disabled={fields.length === 1}
            onClick={() =>
              change({
                ...form,
                fields: fields
                  .filter((_, j) => j !== i)
                  .map((f) => ({
                    ...f,
                    whenChecked:
                      f.whenChecked === undefined || f.whenChecked === i
                        ? undefined
                        : f.whenChecked > i
                          ? f.whenChecked - 1
                          : f.whenChecked,
                  })),
              })
            }
          >
            Remove field
          </button>
        </fieldset>
      ))}
      <button
        disabled={fields.length >= 8}
        onClick={() =>
          change({
            ...form,
            fields: [
              ...fields,
              {
                type: "text",
                label: "Field " + (fields.length + 1),
                required: false,
              },
            ],
          })
        }
      >
        Add field
      </button>
      <label>
        Consent
        <textarea
          maxLength={320}
          value={form.consent}
          onChange={(e) => change({ ...form, consent: e.target.value })}
        />
      </label>
      <label>
        Button text
        <input
          maxLength={48}
          value={form.submit}
          onChange={(e) => change({ ...form, submit: e.target.value })}
        />
      </label>
      <label>
        Success message
        <textarea
          maxLength={400}
          value={form.success}
          onChange={(e) => change({ ...form, success: e.target.value })}
        />
      </label>
      <label>
        After submission
        <input
          key={form.redirect ?? ""}
          placeholder="Optional page path, e.g. thanks"
          maxLength={160}
          defaultValue={form.redirect === undefined ? "" : "/" + form.redirect}
          onBlur={(e) => {
            const target = e.target.value.trim();
            change({
              ...form,
              redirect: target ? target.replace(/^\//, "") : undefined,
            });
          }}
        />
      </label>
      <small>
        Enter / for the homepage or leave blank for the success message.
      </small>
      {!formReady(form) && (
        <p role="alert">
          Fill in all settings and give each field a unique label and distinct
          choices where applicable before publishing.
        </p>
      )}
      <small>
        Only live forms accept messages. Managers can view them in Submissions.
      </small>
    </div>
  );
}
