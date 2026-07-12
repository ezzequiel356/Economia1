-- #############################################################
-- #                                                           #
-- #           SISTEMA CONTABLE - SCRIPT COMPLETO              #
-- #   Plan de Cuentas + Libro Diario   (MySQL 8.0+)           #
-- #                                                           #
-- #   Ejecutar todo el archivo de una sola vez en             #
-- #   MySQL Workbench.                                        #
-- #   Orden: 1) PLAN DE CUENTAS   2) LIBRO DIARIO             #
-- #                                                           #
-- #   Compatible con MariaDB 10.4+ (XAMPP) y MySQL 8.0+.      #
-- #   Se puede ejecutar en phpMyAdmin o en MySQL Workbench.   #
-- #############################################################


-- #############################################################
-- ===========================================================
-- ||          SECCION 1 - PLAN DE CUENTAS                  ||
-- ===========================================================
-- #############################################################

-- ATENCION: la siguiente linea borra la base si ya existe.
DROP DATABASE IF EXISTS PlanDeCuentas;
CREATE DATABASE PlanDeCuentas CHARACTER SET utf8mb4 COLLATE utf8mb4_spanish_ci;
USE PlanDeCuentas;

-- =============================================================
-- TABLA PRINCIPAL
-- =============================================================
CREATE TABLE PlanDeCuentas (
    Codigo       VARCHAR(6)    NOT NULL,
    Nombre       VARCHAR(40)   NOT NULL,
    Saldo        DECIMAL(11,2) NOT NULL DEFAULT 0,
    TipoSaldo    CHAR(1)       NOT NULL,
    CodigoPadre  VARCHAR(6)    NULL,

    CONSTRAINT PK_PlanDeCuentas PRIMARY KEY (Codigo),
    CONSTRAINT FK_CuentaPadre   FOREIGN KEY (CodigoPadre) REFERENCES PlanDeCuentas(Codigo),
    CONSTRAINT CK_TipoSaldo     CHECK (TipoSaldo IN ('D','A')),
    CONSTRAINT CK_Codigo        CHECK (Codigo REGEXP '^[0-9]+$')
) ENGINE=InnoDB;

-- =============================================================
-- TRIGGER 1: Forzar Saldo = 0 al insertar
-- =============================================================
DELIMITER $$
CREATE TRIGGER TR_SaldoCeroAlInsertar
BEFORE INSERT ON PlanDeCuentas
FOR EACH ROW
BEGIN
    SET NEW.Saldo = 0;
END$$

-- =============================================================
-- TRIGGER 2: Bloquear eliminacion si Saldo <> 0
-- =============================================================
CREATE TRIGGER TR_BloquearEliminacion
BEFORE DELETE ON PlanDeCuentas
FOR EACH ROW
BEGIN
    IF OLD.Saldo <> 0 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'No se puede eliminar una cuenta con saldo distinto de cero.';
    END IF;
END$$

-- =============================================================
-- SP ALTA
-- =============================================================
CREATE PROCEDURE SP_AltaCuenta(
    IN p_Codigo      VARCHAR(6),
    IN p_Nombre      VARCHAR(40),
    IN p_TipoSaldo   CHAR(1),
    IN p_CodigoPadre VARCHAR(6)
)
BEGIN
    IF EXISTS (SELECT 1 FROM PlanDeCuentas WHERE Codigo = p_Codigo) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Ya existe una cuenta con ese codigo.';
    END IF;
    INSERT INTO PlanDeCuentas (Codigo, Nombre, Saldo, TipoSaldo, CodigoPadre)
    VALUES (p_Codigo, p_Nombre, 0, p_TipoSaldo, p_CodigoPadre);
END$$

-- =============================================================
-- SP BAJA
-- =============================================================
CREATE PROCEDURE SP_BajaCuenta(
    IN p_Codigo VARCHAR(6)
)
BEGIN
    IF NOT EXISTS (SELECT 1 FROM PlanDeCuentas WHERE Codigo = p_Codigo) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'No existe una cuenta con ese codigo.';
    END IF;
    DELETE FROM PlanDeCuentas WHERE Codigo = p_Codigo;
END$$

-- =============================================================
-- SP MODIFICACION  (NULL = no cambiar ese dato)
-- =============================================================
CREATE PROCEDURE SP_ModificarCuenta(
    IN p_Codigo      VARCHAR(6),
    IN p_NuevoNombre VARCHAR(40),
    IN p_NuevoTipo   CHAR(1),
    IN p_NuevoSaldo  DECIMAL(11,2)
)
BEGIN
    IF NOT EXISTS (SELECT 1 FROM PlanDeCuentas WHERE Codigo = p_Codigo) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'No existe una cuenta con ese codigo.';
    END IF;
    UPDATE PlanDeCuentas
    SET Nombre    = COALESCE(p_NuevoNombre, Nombre),
        TipoSaldo = COALESCE(p_NuevoTipo,   TipoSaldo),
        Saldo     = COALESCE(p_NuevoSaldo,  Saldo)
    WHERE Codigo = p_Codigo;
END$$

-- =============================================================
-- SP CONSULTA  (NULL = todas)
-- =============================================================
CREATE PROCEDURE SP_ConsultarCuentas(
    IN p_Codigo VARCHAR(6)
)
BEGIN
    SELECT
        Codigo, Nombre, Saldo, TipoSaldo, CodigoPadre,
        CASE TipoSaldo WHEN 'D' THEN 'Deudor' WHEN 'A' THEN 'Acreedor' END AS DescripcionTipo
    FROM PlanDeCuentas
    WHERE Codigo = COALESCE(p_Codigo, Codigo)
    ORDER BY Codigo;
END$$
DELIMITER ;

-- =============================================================
-- DATOS DE PRUEBA (PLAN DE CUENTAS BASE)
-- =============================================================
CALL SP_AltaCuenta('1',      'ACTIVO',               'D', NULL);
CALL SP_AltaCuenta('2',      'PASIVO',               'A', NULL);
CALL SP_AltaCuenta('3',      'PATRIMONIO NETO',      'A', NULL);
CALL SP_AltaCuenta('11',     'ACTIVO CORRIENTE',     'D', '1');
CALL SP_AltaCuenta('12',     'ACTIVO NO CORRIENTE',  'D', '1');
CALL SP_AltaCuenta('1101',   'CAJA Y BANCOS',        'D', '11');
CALL SP_AltaCuenta('110101', 'CAJA EN PESOS',        'D', '1101');
CALL SP_AltaCuenta('110102', 'BANCO NACION CTA CTE', 'D', '1101');


-- #############################################################
-- ===========================================================
-- ||          SECCION 2 - LIBRO DIARIO                     ||
-- ===========================================================
-- #############################################################
-- Reglas implementadas:
--  * El numero de asiento comienza en 1 al inicio de cada
--    ejercicio y es correlativo (sin faltantes ni duplicidades).
--  * Cada asiento tiene min 1 cuenta en el Debe y 1 en el Haber,
--    sin limite maximo de cuentas.
--  * Cada asiento respeta la Partida Doble: SUM(Debe)=SUM(Haber).
--  * Articula con el Plan de Cuentas (FK) y solo admite cuentas
--    imputables (hojas).
--  * Guarda fecha y documentacion de respaldo.
--  * Los asientos se pueden VISUALIZAR pero no modificar
--    (triggers que bloquean UPDATE / DELETE).
--  * Correccion: un asiento erroneo no se borra; se marca con
--    error y otro asiento se declara como su rectificacion.
-- =============================================================

-- =============================================================
-- TABLA: Ejercicio contable
-- =============================================================
CREATE TABLE Ejercicio (
    IdEjercicio   INT          NOT NULL AUTO_INCREMENT,
    Anio          INT          NOT NULL,
    FechaInicio   DATE         NOT NULL,
    FechaFin      DATE         NOT NULL,
    Estado        CHAR(1)      NOT NULL DEFAULT 'A',  -- A=Abierto, C=Cerrado

    CONSTRAINT PK_Ejercicio       PRIMARY KEY (IdEjercicio),
    CONSTRAINT UQ_EjercicioAnio   UNIQUE (Anio),
    CONSTRAINT CK_EjercicioEstado CHECK (Estado IN ('A','C')),
    CONSTRAINT CK_EjercicioFechas CHECK (FechaFin >= FechaInicio)
) ENGINE=InnoDB;

-- =============================================================
-- TABLA: Cabecera del asiento
-- =============================================================
CREATE TABLE AsientoCabecera (
    IdAsiento          INT          NOT NULL AUTO_INCREMENT,
    IdEjercicio        INT          NOT NULL,
    NumeroAsiento      INT          NOT NULL,            -- correlativo dentro del ejercicio
    Fecha              DATE         NOT NULL,            -- fecha de realizacion
    Descripcion        VARCHAR(255) NOT NULL,            -- glosa / detalle de la operacion
    DocumentoRespaldo  VARCHAR(100) NOT NULL,            -- comprobante de respaldo
    CorrigeIdAsiento   INT          NULL,                -- si este asiento rectifica a otro
    FechaRegistro      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT PK_AsientoCabecera  PRIMARY KEY (IdAsiento),
    CONSTRAINT FK_AsientoEjercicio FOREIGN KEY (IdEjercicio)      REFERENCES Ejercicio(IdEjercicio),
    CONSTRAINT FK_AsientoCorrige   FOREIGN KEY (CorrigeIdAsiento) REFERENCES AsientoCabecera(IdAsiento),
    CONSTRAINT UQ_AsientoNumero    UNIQUE (IdEjercicio, NumeroAsiento),
    CONSTRAINT CK_AsientoNumero    CHECK (NumeroAsiento >= 1)
    -- Nota: la regla "un asiento no se corrige a si mismo" la garantiza
    -- SP_RegistrarAsiento (MariaDB no permite AUTO_INCREMENT en un CHECK).
) ENGINE=InnoDB;

-- =============================================================
-- TABLA: Detalle del asiento (lineas Debe / Haber)
-- =============================================================
CREATE TABLE AsientoDetalle (
    IdDetalle   INT           NOT NULL AUTO_INCREMENT,
    IdAsiento   INT           NOT NULL,
    Codigo      VARCHAR(6)    NOT NULL,
    Debe        DECIMAL(11,2) NOT NULL DEFAULT 0,
    Haber       DECIMAL(11,2) NOT NULL DEFAULT 0,

    CONSTRAINT PK_AsientoDetalle PRIMARY KEY (IdDetalle),
    CONSTRAINT FK_DetalleAsiento FOREIGN KEY (IdAsiento) REFERENCES AsientoCabecera(IdAsiento),
    CONSTRAINT FK_DetalleCuenta  FOREIGN KEY (Codigo)    REFERENCES PlanDeCuentas(Codigo),
    CONSTRAINT CK_DetalleNoNegativo CHECK (Debe >= 0 AND Haber >= 0),
    -- Cada linea registra movimiento en un unico lado:
    CONSTRAINT CK_DetalleUnLado  CHECK ((Debe > 0 AND Haber = 0) OR (Debe = 0 AND Haber > 0))
) ENGINE=InnoDB;

-- =============================================================
-- TABLA: Marca de error sobre un asiento (metadata, no altera
-- el asiento original que es inalterable).
-- =============================================================
CREATE TABLE AsientoError (
    IdAsiento   INT          NOT NULL,
    Motivo      VARCHAR(255) NOT NULL,
    FechaMarca  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT PK_AsientoError PRIMARY KEY (IdAsiento),
    CONSTRAINT FK_ErrorAsiento FOREIGN KEY (IdAsiento) REFERENCES AsientoCabecera(IdAsiento)
) ENGINE=InnoDB;

-- =============================================================
-- INMUTABILIDAD: el Libro Diario no se modifica ni se borra.
-- =============================================================
DELIMITER $$
CREATE TRIGGER TR_CabeceraNoModificar
BEFORE UPDATE ON AsientoCabecera
FOR EACH ROW
BEGIN
    SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'El Libro Diario es inalterable: no se puede modificar un asiento registrado.';
END$$

CREATE TRIGGER TR_CabeceraNoEliminar
BEFORE DELETE ON AsientoCabecera
FOR EACH ROW
BEGIN
    SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'El Libro Diario es inalterable: no se puede eliminar un asiento registrado.';
END$$

CREATE TRIGGER TR_DetalleNoModificar
BEFORE UPDATE ON AsientoDetalle
FOR EACH ROW
BEGIN
    SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'El Libro Diario es inalterable: no se puede modificar el detalle de un asiento.';
END$$

CREATE TRIGGER TR_DetalleNoEliminar
BEFORE DELETE ON AsientoDetalle
FOR EACH ROW
BEGIN
    SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'El Libro Diario es inalterable: no se puede eliminar el detalle de un asiento.';
END$$

-- =============================================================
-- SP: Abrir ejercicio contable
-- (FechaInicio / FechaFin NULL => 1-ene al 31-dic del anio)
-- =============================================================
CREATE PROCEDURE SP_AbrirEjercicio(
    IN p_Anio        INT,
    IN p_FechaInicio DATE,
    IN p_FechaFin    DATE
)
BEGIN
    IF EXISTS (SELECT 1 FROM Ejercicio WHERE Anio = p_Anio) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Ya existe un ejercicio para ese anio.';
    END IF;

    SET p_FechaInicio = COALESCE(p_FechaInicio, MAKEDATE(p_Anio, 1));
    SET p_FechaFin    = COALESCE(p_FechaFin, STR_TO_DATE(CONCAT(p_Anio, '-12-31'), '%Y-%m-%d'));

    INSERT INTO Ejercicio (Anio, FechaInicio, FechaFin, Estado)
    VALUES (p_Anio, p_FechaInicio, p_FechaFin, 'A');

    SELECT LAST_INSERT_ID() AS IdEjercicio;
END$$

-- =============================================================
-- SP: Cerrar ejercicio contable
-- =============================================================
CREATE PROCEDURE SP_CerrarEjercicio(
    IN p_IdEjercicio INT
)
BEGIN
    IF NOT EXISTS (SELECT 1 FROM Ejercicio WHERE IdEjercicio = p_IdEjercicio) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'No existe el ejercicio indicado.';
    END IF;
    UPDATE Ejercicio SET Estado = 'C' WHERE IdEjercicio = p_IdEjercicio;
END$$

-- =============================================================
-- SP: Reabrir ejercicio contable (por si se cerro por error)
-- =============================================================
CREATE PROCEDURE SP_ReabrirEjercicio(
    IN p_IdEjercicio INT
)
BEGIN
    IF NOT EXISTS (SELECT 1 FROM Ejercicio WHERE IdEjercicio = p_IdEjercicio) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'No existe el ejercicio indicado.';
    END IF;
    UPDATE Ejercicio SET Estado = 'A' WHERE IdEjercicio = p_IdEjercicio;
END$$

-- =============================================================
-- SP NUCLEO: Registrar asiento (Partida Doble)
-- El detalle llega como JSON:
--   [{"Codigo":"110101","Debe":1000,"Haber":0},
--    {"Codigo":"310101","Debe":0,"Haber":1000}]
-- Devuelve IdAsiento y NumeroAsiento asignado.
-- =============================================================
CREATE PROCEDURE SP_RegistrarAsiento(
    IN p_IdEjercicio          INT,
    IN p_Fecha                DATE,
    IN p_Descripcion          VARCHAR(255),
    IN p_DocumentoRespaldo    VARCHAR(100),
    IN p_DetalleJSON          JSON,
    IN p_CorrigeNumeroAsiento INT
)
BEGIN
    DECLARE v_Estado          CHAR(1)       DEFAULT NULL;
    DECLARE v_FechaInicio     DATE;
    DECLARE v_FechaFin        DATE;
    DECLARE v_TotalDebe       DECIMAL(13,2);
    DECLARE v_TotalHaber      DECIMAL(13,2);
    DECLARE v_CantLineas      INT;
    DECLARE v_CantDebe        INT;
    DECLARE v_CantHaber       INT;
    DECLARE v_Numero          INT;
    DECLARE v_IdAsiento       INT;
    DECLARE v_CorrigeIdAsiento INT DEFAULT NULL;
    DECLARE v_msg             VARCHAR(255);
    DECLARE v_i               INT;
    DECLARE v_n               INT;

    -- Ante cualquier error: deshacer y propagar el mensaje original.
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        DROP TEMPORARY TABLE IF EXISTS tmp_detalle;
        RESIGNAL;
    END;

    -- --- Validacion: ejercicio existente y abierto -----------
    SELECT Estado, FechaInicio, FechaFin
      INTO v_Estado, v_FechaInicio, v_FechaFin
    FROM Ejercicio WHERE IdEjercicio = p_IdEjercicio;

    IF v_Estado IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'No existe el ejercicio indicado.';
    END IF;
    IF v_Estado = 'C' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El ejercicio esta cerrado: no admite nuevos asientos.';
    END IF;

    -- --- Validacion: fecha dentro del ejercicio --------------
    IF p_Fecha < v_FechaInicio OR p_Fecha > v_FechaFin THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La fecha del asiento esta fuera del periodo del ejercicio.';
    END IF;

    -- --- Validacion: documentacion de respaldo obligatoria ---
    IF p_DocumentoRespaldo IS NULL OR TRIM(p_DocumentoRespaldo) = '' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Debe indicar la documentacion de respaldo.';
    END IF;

    -- --- Validacion: JSON valido -----------------------------
    IF p_DetalleJSON IS NULL OR JSON_VALID(p_DetalleJSON) = 0 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El detalle no es un JSON valido.';
    END IF;

    -- --- Materializar el detalle JSON en una tabla temporal --
    -- Recorremos el array con un bucle (en vez de JSON_TABLE) para
    -- ser compatibles con la MariaDB de XAMPP, que no lo soporta.
    DROP TEMPORARY TABLE IF EXISTS tmp_detalle;
    CREATE TEMPORARY TABLE tmp_detalle (
        Codigo VARCHAR(6),
        Debe   DECIMAL(11,2),
        Haber  DECIMAL(11,2)
    );
    SET v_n = JSON_LENGTH(p_DetalleJSON);
    SET v_i = 0;
    WHILE v_i < v_n DO
        INSERT INTO tmp_detalle (Codigo, Debe, Haber)
        VALUES (
            JSON_UNQUOTE(JSON_EXTRACT(p_DetalleJSON, CONCAT('$[', v_i, '].Codigo'))),
            COALESCE(JSON_UNQUOTE(JSON_EXTRACT(p_DetalleJSON, CONCAT('$[', v_i, '].Debe'))),  0),
            COALESCE(JSON_UNQUOTE(JSON_EXTRACT(p_DetalleJSON, CONCAT('$[', v_i, '].Haber'))), 0)
        );
        SET v_i = v_i + 1;
    END WHILE;

    -- --- Validacion: hay lineas ------------------------------
    SELECT COUNT(*) INTO v_CantLineas FROM tmp_detalle;
    IF v_CantLineas = 0 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El asiento no tiene lineas de detalle.';
    END IF;

    -- --- Validacion: todas las cuentas existen ---------------
    IF EXISTS (
        SELECT 1 FROM tmp_detalle d
        LEFT JOIN PlanDeCuentas p ON p.Codigo = d.Codigo
        WHERE p.Codigo IS NULL
    ) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Alguna cuenta del detalle no existe en el Plan de Cuentas.';
    END IF;

    -- --- Validacion: solo cuentas imputables (hojas) ---------
    IF EXISTS (
        SELECT 1 FROM tmp_detalle d
        WHERE EXISTS (SELECT 1 FROM PlanDeCuentas h WHERE h.CodigoPadre = d.Codigo)
    ) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'No se puede imputar a una cuenta de agrupacion (tiene subcuentas).';
    END IF;

    -- --- Validacion: cada linea mueve un unico lado ----------
    IF EXISTS (
        SELECT 1 FROM tmp_detalle
        WHERE NOT ((Debe > 0 AND Haber = 0) OR (Debe = 0 AND Haber > 0))
    ) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Cada linea debe tener importe en Debe o en Haber (no ambos, no ninguno).';
    END IF;

    -- --- Totales y conteos -----------------------------------
    SELECT
        SUM(CASE WHEN Debe  > 0 THEN 1 ELSE 0 END),
        SUM(CASE WHEN Haber > 0 THEN 1 ELSE 0 END),
        COALESCE(SUM(Debe), 0),
        COALESCE(SUM(Haber), 0)
      INTO v_CantDebe, v_CantHaber, v_TotalDebe, v_TotalHaber
    FROM tmp_detalle;

    IF v_CantDebe < 1 OR v_CantHaber < 1 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El asiento requiere al menos una cuenta en el Debe y una en el Haber.';
    END IF;

    IF v_TotalDebe <> v_TotalHaber THEN
        SET v_msg = CONCAT('Partida Doble: la suma del Debe (', v_TotalDebe,
                           ') no coincide con la del Haber (', v_TotalHaber, ').');
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_msg;
    END IF;

    -- --- Validacion: asiento corregido (si se indica) --------
    IF p_CorrigeNumeroAsiento IS NOT NULL THEN
        SELECT IdAsiento INTO v_CorrigeIdAsiento
        FROM AsientoCabecera
        WHERE IdEjercicio = p_IdEjercicio AND NumeroAsiento = p_CorrigeNumeroAsiento;

        IF v_CorrigeIdAsiento IS NULL THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El asiento a corregir no existe en este ejercicio.';
        END IF;
    END IF;

    -- --- Registro atomico ------------------------------------
    START TRANSACTION;

    SELECT COALESCE(MAX(NumeroAsiento), 0) + 1 INTO v_Numero
    FROM AsientoCabecera WHERE IdEjercicio = p_IdEjercicio FOR UPDATE;

    INSERT INTO AsientoCabecera (IdEjercicio, NumeroAsiento, Fecha, Descripcion, DocumentoRespaldo, CorrigeIdAsiento)
    VALUES (p_IdEjercicio, v_Numero, p_Fecha, p_Descripcion, p_DocumentoRespaldo, v_CorrigeIdAsiento);

    SET v_IdAsiento = LAST_INSERT_ID();

    INSERT INTO AsientoDetalle (IdAsiento, Codigo, Debe, Haber)
    SELECT v_IdAsiento, Codigo, Debe, Haber FROM tmp_detalle;

    -- Si rectifica a otro asiento, lo deja marcado con error
    -- (sin pisar una marca cargada manualmente antes).
    IF v_CorrigeIdAsiento IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM AsientoError WHERE IdAsiento = v_CorrigeIdAsiento) THEN
        INSERT INTO AsientoError (IdAsiento, Motivo)
        VALUES (v_CorrigeIdAsiento, CONCAT('Corregido por el asiento Nro ', v_Numero, ' del ejercicio.'));
    END IF;

    COMMIT;
    DROP TEMPORARY TABLE IF EXISTS tmp_detalle;

    SELECT v_IdAsiento AS IdAsiento, v_Numero AS NumeroAsiento;
END$$

-- =============================================================
-- SP: Marcar (o actualizar) que un asiento tiene un error
-- =============================================================
CREATE PROCEDURE SP_MarcarError(
    IN p_IdEjercicio   INT,
    IN p_NumeroAsiento INT,
    IN p_Motivo        VARCHAR(255)
)
BEGIN
    DECLARE v_IdAsiento INT DEFAULT NULL;

    SELECT IdAsiento INTO v_IdAsiento
    FROM AsientoCabecera
    WHERE IdEjercicio = p_IdEjercicio AND NumeroAsiento = p_NumeroAsiento;

    IF v_IdAsiento IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El asiento indicado no existe en este ejercicio.';
    END IF;
    IF p_Motivo IS NULL OR TRIM(p_Motivo) = '' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Debe indicar el motivo del error.';
    END IF;

    -- Upsert: la accion humana pisa el motivo previo.
    INSERT INTO AsientoError (IdAsiento, Motivo, FechaMarca)
    VALUES (v_IdAsiento, p_Motivo, NOW())
    ON DUPLICATE KEY UPDATE Motivo = VALUES(Motivo), FechaMarca = NOW();
END$$

-- =============================================================
-- SP: Consultar Libro Diario (solo visualizacion)
-- =============================================================
CREATE PROCEDURE SP_ConsultarLibroDiario(
    IN p_IdEjercicio   INT,
    IN p_NumeroAsiento INT
)
BEGIN
    SELECT *
    FROM vw_LibroDiario
    WHERE IdEjercicio   = COALESCE(p_IdEjercicio, IdEjercicio)
      AND NumeroAsiento = COALESCE(p_NumeroAsiento, NumeroAsiento)
    ORDER BY IdEjercicio, NumeroAsiento, IdDetalle;
END$$
DELIMITER ;

-- =============================================================
-- VISTA: Libro Diario completo (cabecera + detalle + cuenta)
-- =============================================================
CREATE VIEW vw_LibroDiario AS
SELECT
    e.Anio,
    c.IdEjercicio,
    c.IdAsiento,
    c.NumeroAsiento,
    c.Fecha,
    c.Descripcion,
    c.DocumentoRespaldo,
    cor.NumeroAsiento AS CorrigeAsiento,
    CASE WHEN err.IdAsiento IS NOT NULL THEN 1 ELSE 0 END AS TieneError,
    err.Motivo AS MotivoError,
    (SELECT cc.NumeroAsiento FROM AsientoCabecera cc
      WHERE cc.CorrigeIdAsiento = c.IdAsiento
      ORDER BY cc.NumeroAsiento LIMIT 1) AS CorregidoPorAsiento,
    d.IdDetalle,
    d.Codigo,
    p.Nombre AS Cuenta,
    d.Debe,
    d.Haber
FROM AsientoCabecera c
JOIN Ejercicio       e   ON e.IdEjercicio = c.IdEjercicio
JOIN AsientoDetalle  d   ON d.IdAsiento   = c.IdAsiento
JOIN PlanDeCuentas   p   ON p.Codigo      = d.Codigo
LEFT JOIN AsientoCabecera cor ON cor.IdAsiento = c.CorrigeIdAsiento
LEFT JOIN AsientoError    err ON err.IdAsiento = c.IdAsiento;

-- =============================================================
-- VISTA: Cabeceras (una fila por asiento) para el listado web
-- =============================================================
CREATE VIEW vw_AsientosCabecera AS
SELECT
    e.Anio,
    c.IdEjercicio,
    c.IdAsiento,
    c.NumeroAsiento,
    c.Fecha,
    c.Descripcion,
    c.DocumentoRespaldo,
    cor.NumeroAsiento AS CorrigeAsiento,
    CASE WHEN err.IdAsiento IS NOT NULL THEN 1 ELSE 0 END AS TieneError,
    err.Motivo AS MotivoError,
    (SELECT cc.NumeroAsiento FROM AsientoCabecera cc
      WHERE cc.CorrigeIdAsiento = c.IdAsiento
      ORDER BY cc.NumeroAsiento LIMIT 1) AS CorregidoPorAsiento,
    (SELECT SUM(d.Debe)  FROM AsientoDetalle d WHERE d.IdAsiento = c.IdAsiento) AS TotalDebe,
    (SELECT SUM(d.Haber) FROM AsientoDetalle d WHERE d.IdAsiento = c.IdAsiento) AS TotalHaber
FROM AsientoCabecera c
JOIN Ejercicio e   ON e.IdEjercicio = c.IdEjercicio
LEFT JOIN AsientoCabecera cor ON cor.IdAsiento = c.CorrigeIdAsiento
LEFT JOIN AsientoError    err ON err.IdAsiento = c.IdAsiento;

-- =============================================================
-- VISTA: Saldos por cuenta (mayorizacion en vivo)
-- =============================================================
CREATE VIEW vw_SaldosPorCuenta AS
SELECT
    p.Codigo,
    p.Nombre,
    p.TipoSaldo,
    SUM(d.Debe)  AS TotalDebe,
    SUM(d.Haber) AS TotalHaber,
    CASE p.TipoSaldo
        WHEN 'D' THEN SUM(d.Debe)  - SUM(d.Haber)
        WHEN 'A' THEN SUM(d.Haber) - SUM(d.Debe)
    END AS Saldo
FROM PlanDeCuentas p
JOIN AsientoDetalle d ON d.Codigo = p.Codigo
GROUP BY p.Codigo, p.Nombre, p.TipoSaldo;

-- =============================================================
-- SEGURIDAD: roles y permisos (OPCIONAL)
-- -------------------------------------------------------------
-- En XAMPP la app se conecta como root, asi que esta seccion no
-- es necesaria para que funcione, y la sintaxis de roles cambia
-- entre MariaDB y MySQL. Por eso queda COMENTADA como referencia.
-- La inalterabilidad del Libro Diario NO depende de los roles:
-- la garantizan los triggers TR_*NoModificar / TR_*NoEliminar.
--
-- Para habilitarla en MySQL 8 (Oracle), descomentar:
-- CREATE ROLE IF NOT EXISTS Operador, Administrador;
-- GRANT SELECT, INSERT, UPDATE ON PlanDeCuentas.PlanDeCuentas TO Operador; -- sin DELETE
-- GRANT SELECT, INSERT, UPDATE, DELETE ON PlanDeCuentas.PlanDeCuentas TO Administrador;
-- GRANT SELECT, INSERT ON PlanDeCuentas.Ejercicio       TO Operador;
-- GRANT SELECT, INSERT ON PlanDeCuentas.AsientoCabecera TO Operador;
-- GRANT SELECT, INSERT ON PlanDeCuentas.AsientoDetalle  TO Operador;
-- GRANT SELECT ON PlanDeCuentas.vw_LibroDiario      TO Operador, Administrador;
-- GRANT SELECT ON PlanDeCuentas.vw_AsientosCabecera TO Operador, Administrador;
-- GRANT SELECT ON PlanDeCuentas.vw_SaldosPorCuenta  TO Operador, Administrador;
-- GRANT EXECUTE ON PROCEDURE PlanDeCuentas.SP_RegistrarAsiento TO Operador, Administrador;
-- (y asi con el resto de procedimientos)

-- =============================================================
-- CUENTAS ADICIONALES NECESARIAS PARA ARTICULAR EL DIARIO
-- =============================================================
CALL SP_AltaCuenta('1103',   'BIENES DE CAMBIO',      'D', '11');
CALL SP_AltaCuenta('110301', 'MERCADERIAS',           'D', '1103');
CALL SP_AltaCuenta('21',     'PASIVO CORRIENTE',      'A', '2');
CALL SP_AltaCuenta('2101',   'DEUDAS COMERCIALES',    'A', '21');
CALL SP_AltaCuenta('210101', 'PROVEEDORES',           'A', '2101');
CALL SP_AltaCuenta('31',     'CAPITAL',               'A', '3');
CALL SP_AltaCuenta('3101',   'CAPITAL SOCIAL',        'A', '31');
CALL SP_AltaCuenta('310101', 'APORTES DE LOS SOCIOS', 'A', '3101');

-- =============================================================
-- DATOS DE PRUEBA: un ejercicio con asientos de ejemplo
-- =============================================================
CALL SP_AbrirEjercicio(2026, '2026-01-01', '2026-12-31');
SET @ej = (SELECT IdEjercicio FROM Ejercicio WHERE Anio = 2026);

-- Asiento 1: Aporte de capital (1 Debe / 1 Haber)
CALL SP_RegistrarAsiento(@ej, '2026-01-02',
     'Constitucion: aporte de capital en efectivo',
     'Acta de constitucion Nro 1',
     '[{"Codigo":"110101","Debe":100000,"Haber":0},
       {"Codigo":"310101","Debe":0,"Haber":100000}]',
     NULL);

-- Asiento 2: Deposito de efectivo en banco (1 Debe / 1 Haber)
CALL SP_RegistrarAsiento(@ej, '2026-01-05',
     'Deposito de efectivo en cuenta corriente',
     'Boleta de deposito Nro 45',
     '[{"Codigo":"110102","Debe":60000,"Haber":0},
       {"Codigo":"110101","Debe":0,"Haber":60000}]',
     NULL);

-- Asiento 3: Compra de mercaderias (1 Debe / 2 Haber -> sin tope)
CALL SP_RegistrarAsiento(@ej, '2026-01-10',
     'Compra de mercaderias: 30% banco, 70% cuenta corriente',
     'Factura A 0001-00000200',
     '[{"Codigo":"110301","Debe":80000,"Haber":0},
       {"Codigo":"110102","Debe":0,"Haber":30000},
       {"Codigo":"210101","Debe":0,"Haber":50000}]',
     NULL);

-- --- Flujo de correccion (ejemplo) ---------------------------
-- 1) Se marca el asiento 3 como erroneo:
CALL SP_MarcarError(@ej, 3, 'Error de tipologia: el pago se imputo a Banco y correspondia a Caja.');

-- 2) Asiento 4: correccion que rectifica al asiento 3:
CALL SP_RegistrarAsiento(@ej, '2026-01-12',
     'Correccion asiento 3: reclasifica el pago de Banco a Caja',
     'Nota interna Nro 1',
     '[{"Codigo":"110102","Debe":30000,"Haber":0},
       {"Codigo":"110101","Debe":0,"Haber":30000}]',
     3);

-- =============================================================
-- VERIFICACION FINAL
-- =============================================================
CALL SP_ConsultarCuentas(NULL);          -- plan de cuentas
CALL SP_ConsultarLibroDiario(NULL, NULL);-- todos los asientos
SELECT * FROM vw_SaldosPorCuenta;        -- saldos mayorizados
