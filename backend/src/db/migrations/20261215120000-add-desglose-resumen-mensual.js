// `desglose` en las fotos mensuales del Consolidado (Baía Kristal y Oliv): el detalle por inmueble que se guarda al cerrar
// el mes junto con los totales, para poder descargar el "detallado" de un mes cerrado. Los meses cerrados antes de esta
// migración quedan en null (solo tienen totales). Idempotente.
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query('ALTER TABLE resumen_cartera_mensual ADD COLUMN IF NOT EXISTS desglose JSONB');
    await queryInterface.sequelize.query('ALTER TABLE oliv_resumen_mensual ADD COLUMN IF NOT EXISTS desglose JSONB');
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query('ALTER TABLE resumen_cartera_mensual DROP COLUMN IF EXISTS desglose');
    await queryInterface.sequelize.query('ALTER TABLE oliv_resumen_mensual DROP COLUMN IF EXISTS desglose');
  },
};
