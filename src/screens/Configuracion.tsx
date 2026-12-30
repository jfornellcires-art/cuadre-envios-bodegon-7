import { useEffect, useRef, useState } from "react";
import { nuevoId } from "../money";
import {
  AVISO_ESPACIO,
  cambiarPin,
  datosV1,
  descargarRespaldo,
  importarRespaldo,
  leerEspacio,
  olvidarV1,
  textoEspacio,
  type Espacio,
} from "../store";
import type { RespaldoAuto } from "../respaldo";
import { ConfigDesarrollador } from "./AccesoDesarrollador";
import { RespaldoPC } from "./RespaldoPC";
import type { Compania, Datos, Operadora } from "../types";

interface Props {
  datos: Datos;
  actualizar: (fn: (d: Datos) => Datos) => void;
  recargar: () => Promise<void>;
  /** Todos los días: hace falta para saber si algo está en uso y para el respaldo. */
  leerTodo: () => Promise<Datos>;
  respaldo: RespaldoAuto;
  parte: "operadoras" | "companias" | "cuenta";
}

/** Campo para poner un PIN nuevo; el PIN actual nunca se muestra. */
export function CambiarPin({ id }: { id: string }) {
  const [pin, setPin] = useState("");
  const [msg, setMsg] = useState("");
  const guardar = async () => {
    try {
      await cambiarPin(id, pin);
      setPin("");
      setMsg("Guardado");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Error");
    }
  };
  return (
    <span className="pin">
      <input
        value={pin}
        inputMode="numeric"
        maxLength={8}
        placeholder="PIN nuevo"
        onChange={(e) => {
          setPin(e.target.value.replace(/\D/g, ""));
          setMsg("");
        }}
      />
      <button disabled={pin.length < 4} onClick={() => void guardar()}>
        Cambiar
      </button>
      {msg && <small>{msg}</small>}
    </span>
  );
}

/** Cuánto ocupa la base de datos en la nube. */
function EspacioUsado() {
  const [espacio, setEspacio] = useState<Espacio | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    leerEspacio()
      .then(setEspacio)
      .catch(() => setError(true));
  }, []);
  return (
    <p>
      Espacio usado en la nube:{" "}
      <strong>
        {espacio
          ? textoEspacio(espacio)
          : error
            ? "no se pudo leer"
            : "leyendo…"}
      </strong>
      <br />
      <small className="muted">
        El Panel de hoy avisa al llegar al {AVISO_ESPACIO * 100}%.
      </small>
    </p>
  );
}

export function Configuracion({
  datos,
  actualizar,
  recargar,
  leerTodo,
  respaldo,
  parte,
}: Props) {
  const [v1, setV1] = useState(datosV1);
  const [nuevaOp, setNuevaOp] = useState("");
  const [nuevaCo, setNuevaCo] = useState("");
  const archivo = useRef<HTMLInputElement>(null);

  const setOp = (id: string, cambio: Partial<Operadora>) =>
    actualizar((d) => ({
      ...d,
      operadoras: d.operadoras.map((o) =>
        o.id === id ? { ...o, ...cambio } : o,
      ),
    }));
  /** Todos los días guardados, o null (con aviso) si no se pudieron leer. */
  const todo = async (para: string) => {
    try {
      return await leerTodo();
    } catch {
      window.alert(`No hay conexión con el servidor. No se puede ${para}.`);
      return null;
    }
  };
  const companiaEnUso = (completo: Datos, id: string) =>
    completo.turnos.some((t) => {
      const l = t.lineas[id];
      return !!l && (l.recibos || l.debitos || l.cancelados || l.canceladosDebito || l.entregas);
    }) ||
    Object.values(completo.resumenes).some(
      (r) => !!r.out[id] || r.bolsas.some((b) => b.companiaId === id),
    );

  const eliminarCo = async (c: Compania) => {
    const completo = await todo(`eliminar ${c.nombre}`);
    if (!completo) return;
    if (companiaEnUso(completo, c.id)) {
      if (
        window.confirm(
          `${c.nombre} tiene montos guardados en turnos anteriores, por eso no se puede borrar sin dañar el historial.\n\n¿Desactivarla? Dejará de salir en los turnos nuevos, pero se mantiene en los reportes viejos.`,
        )
      )
        setCo(c.id, { activa: false });
      return;
    }
    if (window.confirm(`¿Eliminar ${c.nombre}?`))
      actualizar((d) => ({
        ...d,
        companias: d.companias.filter((x) => x.id !== c.id),
      }));
  };

  const eliminarOp = async (o: Operadora) => {
    const completo = await todo(`eliminar a ${o.nombre}`);
    if (!completo) return;
    if (completo.turnos.some((t) => t.operadoraId === o.id)) {
      if (
        window.confirm(
          `${o.nombre} tiene turnos guardados, por eso no se puede borrar sin dañar el historial.\n\n¿Desactivarla? Ya no podrá entrar, pero sus turnos se mantienen.`,
        )
      )
        setOp(o.id, { activa: false });
      return;
    }
    if (window.confirm(`¿Eliminar a ${o.nombre}?`))
      actualizar((d) => ({
        ...d,
        operadoras: d.operadoras.filter((x) => x.id !== o.id),
      }));
  };

  const setCo = (id: string, cambio: Partial<Compania>) =>
    actualizar((d) => ({
      ...d,
      companias: d.companias.map((c) =>
        c.id === id ? { ...c, ...cambio } : c,
      ),
    }));

  const agregarOp = () => {
    if (!nuevaOp.trim()) return;
    actualizar((d) => ({
      ...d,
      operadoras: [
        ...d.operadoras,
        { id: nuevoId(), nombre: nuevaOp.trim(), pin: "1234", activa: true },
      ],
    }));
    setNuevaOp("");
  };
  const agregarCo = () => {
    if (!nuevaCo.trim()) return;
    actualizar((d) => ({
      ...d,
      companias: [
        ...d.companias,
        {
          id: nuevoId(),
          nombre: nuevaCo.trim(),
          tipo: "envio",
          tieneDebitos: false,
          tieneCancelados: false,
          activa: true,
        },
      ],
    }));
    setNuevaCo("");
  };

  const importar = async (d: Datos) => {
    if (
      !window.confirm(
        "Esto carga los turnos del respaldo y reemplaza compañías y operadoras. ¿Continuar?",
      )
    )
      return false;
    try {
      const r = await importarRespaldo(d);
      await recargar();
      window.alert(`Listo: se cargaron ${r.turnos} turnos.`);
      return true;
    } catch (e) {
      window.alert(
        `No se pudo cargar: ${e instanceof Error ? e.message : "error"}`,
      );
      return false;
    }
  };

  const cargarRespaldo = async (f: File) => {
    try {
      const d = JSON.parse(await f.text()) as Datos;
      if (d.version !== 1 || !Array.isArray(d.turnos))
        throw new Error("formato");
      await importar(d);
    } catch {
      window.alert("El archivo no es un respaldo válido.");
    }
  };

  return (
    <>
      {v1 && (
        <div className="card aviso">
          <h2>Datos de la versión anterior</h2>
          <p>
            Este navegador tiene {v1.turnos.length} turno(s) y{" "}
            {v1.operadoras.length} operadora(s) de la versión 1, que guardaba
            solo en esta PC. ¿Subirlos a la nube?
          </p>
          <div className="acciones">
            <button
              className="primary"
              onClick={async () => {
                if (await importar(v1)) {
                  olvidarV1();
                  setV1(null);
                }
              }}
            >
              Subir a la nube
            </button>
            <button
              onClick={() => {
                if (
                  window.confirm(
                    "¿Borrar los datos viejos de este navegador sin subirlos?",
                  )
                ) {
                  olvidarV1();
                  setV1(null);
                }
              }}
            >
              Descartar
            </button>
          </div>
        </div>
      )}

      {parte === "operadoras" && (
        <div className="card">
          <h2>Operadoras</h2>
          <p className="hint">
            PIN inicial de cada operadora nueva: 1234. Escriba un PIN nuevo y
            pulse Cambiar.
          </p>
          <table className="grid">
            <thead>
              <tr>
                <th>Nombre</th>
                <th>Cambiar PIN</th>
                <th>Activa</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {datos.operadoras.map((o) => (
                <tr key={o.id}>
                  <td>
                    <input
                      value={o.nombre}
                      onChange={(e) => setOp(o.id, { nombre: e.target.value })}
                    />
                  </td>
                  <td>
                    <CambiarPin id={o.id} />
                  </td>
                  <td>
                    <input
                      type="checkbox"
                      checked={o.activa}
                      onChange={(e) =>
                        setOp(o.id, { activa: e.target.checked })
                      }
                    />
                  </td>
                  <td>
                    <button onClick={() => void eliminarOp(o)}>Eliminar</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="acciones">
            <input
              placeholder="Nombre de la operadora"
              value={nuevaOp}
              onChange={(e) => setNuevaOp(e.target.value)}
            />
            <button onClick={agregarOp}>Agregar operadora</button>
          </div>
        </div>
      )}

      {parte === "companias" && (
        <div className="card">
          <h2>Compañías</h2>
          <table className="grid">
            <thead>
              <tr>
                <th>Nombre</th>
                <th>Tipo</th>
                <th>Débitos</th>
                <th>Cancelados</th>
                <th>Activa</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {datos.companias.map((c) => (
                <tr key={c.id}>
                  <td>
                    <input
                      value={c.nombre}
                      onChange={(e) => setCo(c.id, { nombre: e.target.value })}
                    />
                  </td>
                  <td>
                    <select
                      value={c.tipo}
                      onChange={(e) =>
                        setCo(c.id, {
                          tipo: e.target.value as Compania["tipo"],
                        })
                      }
                    >
                      <option value="envio">Envío</option>
                      <option value="servicio">Otro servicio</option>
                    </select>
                  </td>
                  <td>
                    <input
                      type="checkbox"
                      checked={c.tieneDebitos}
                      onChange={(e) =>
                        setCo(c.id, { tieneDebitos: e.target.checked })
                      }
                    />
                  </td>
                  <td>
                    <input
                      type="checkbox"
                      checked={c.tieneCancelados}
                      onChange={(e) =>
                        setCo(c.id, { tieneCancelados: e.target.checked })
                      }
                    />
                  </td>
                  <td>
                    <input
                      type="checkbox"
                      checked={c.activa}
                      onChange={(e) =>
                        setCo(c.id, { activa: e.target.checked })
                      }
                    />
                  </td>
                  <td>
                    <button onClick={() => void eliminarCo(c)}>Eliminar</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="acciones">
            <input
              placeholder="Nombre de la compañía"
              value={nuevaCo}
              onChange={(e) => setNuevaCo(e.target.value)}
            />
            <button onClick={agregarCo}>Agregar compañía</button>
          </div>
        </div>
      )}

      {parte === "cuenta" && (
        <div className="card">
          <h2>Encargada y respaldo</h2>
          <label>
            PIN de encargada
            <CambiarPin id="admin" />
          </label>
          <p className="hint">
            Los datos se guardan en la nube. El respaldo es opcional, por si
            quiere una copia en su PC.
          </p>
          <EspacioUsado />
          <div className="acciones">
            <button
              onClick={async () => {
                const completo = await todo("descargar el respaldo");
                if (completo) descargarRespaldo(completo);
              }}
            >
              Descargar respaldo
            </button>
            <button onClick={() => archivo.current?.click()}>
              Cargar respaldo
            </button>
            <input
              ref={archivo}
              type="file"
              accept="application/json"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) cargarRespaldo(f);
                e.target.value = "";
              }}
            />
          </div>
        </div>
      )}

      {parte === "cuenta" && <RespaldoPC respaldo={respaldo} />}

      {parte === "cuenta" && <ConfigDesarrollador />}
    </>
  );
}
