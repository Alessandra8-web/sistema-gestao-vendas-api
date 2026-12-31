const sqlite3 = require('sqlite3').verbose();

const db = new sqlite3.Database(process.env.DB_PATH || './vendas.db', (erro) => {
    if (erro) {
        console.error('Erro ao conectar ao banco:', erro.message);
    } else {
        console.log('Banco de dados conectado com sucesso!');
    }
});
db.serialize();
db.run(`
    
    CREATE TABLE IF NOT EXISTS clientes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nome TEXT NOT NULL,
        email TEXT NOT NULL,
        telefone TEXT
    )
`);
db.run(`
    CREATE TABLE IF NOT EXISTS produtos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nome TEXT NOT NULL,
        descricao TEXT,
        preco REAL NOT NULL,
        estoque INTEGER NOT NULL
    )
`);
db.run(`
    CREATE TABLE IF NOT EXISTS pedidos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        cliente_id INTEGER NOT NULL,
        produto_id INTEGER NOT NULL,
        quantidade INTEGER NOT NULL,
        valor_total REAL NOT NULL,
        forma_pagamento TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'Pendente',
        data_pedido DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (cliente_id) REFERENCES clientes(id),
        FOREIGN KEY (produto_id) REFERENCES produtos(id)
    )
`);
db.run(`
    CREATE TABLE IF NOT EXISTS usuarios (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nome TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        senha TEXT NOT NULL
    )
`, async (erro) => {
    if (erro) {
        console.error("Erro ao criar tabela usuarios:", erro);
        return;
    }

    const email = process.env.ADMIN_EMAIL;
    const senha = process.env.ADMIN_PASSWORD;

    if (!email || !senha) return;

    try {
        const bcrypt = require('bcrypt');
        const senhaHash = await bcrypt.hash(senha, 10);

        db.run(
            `INSERT INTO usuarios (nome, email, senha)
             VALUES (?, ?, ?)
             ON CONFLICT(email) DO NOTHING`,
            ["Administrador", email, senhaHash],
            (erro) => {
                if (erro) {
                    console.error("Erro ao criar usuário inicial:", erro);
                }
            }
        );
    } catch (erro) {
        console.error("Erro ao preparar usuário inicial:", erro);
    }
});
// Controle automático de estoque ao registrar pedidos
db.run(`
    CREATE TRIGGER IF NOT EXISTS controlar_estoque_pedido
    BEFORE INSERT ON pedidos
    FOR EACH ROW
    BEGIN
        SELECT CASE
            WHEN NEW.quantidade <= 0
                OR typeof(NEW.quantidade) != 'integer'
            THEN RAISE(ABORT, 'Quantidade invalida')
        END;

        UPDATE produtos
        SET estoque = estoque - NEW.quantidade
        WHERE id = NEW.produto_id
          AND estoque >= NEW.quantidade;

        SELECT CASE
            WHEN changes() = 0
            THEN RAISE(ABORT, 'Estoque insuficiente')
        END;
    END;
`, (erro) => {
    if (erro) {
        console.error('Erro ao criar controle de estoque:', erro.message);
        process.exit(1);
    } else {
        console.log('Controle de estoque configurado com sucesso!');
    }
});
module.exports = db;