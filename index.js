const express = require('express');
const cors = require('cors');
const bcrypt = require('bcrypt');
const db = require('./database');
const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());

app.get('/', (req, res) => {
    res.json({
        mensagem: 'API do Sistema de Gestão de Vendas Online funcionando!'
    });
});

// Cadastrar usuário com senha protegida por hash
app.post('/usuarios', async (req, res) => {
    const { nome, email, senha } = req.body;

    if (!nome || !email || !senha) {
        return res.status(400).json({
            erro: 'Nome, e-mail e senha são obrigatórios.'
        });
    }

    try {
        const senhaHash = await bcrypt.hash(senha, 10);
        const sql = `INSERT INTO usuarios (nome, email, senha) VALUES (?, ?, ?)`;

        db.run(sql, [nome, email, senhaHash], function (erro) {
            if (erro) {
                if (erro.code === 'SQLITE_CONSTRAINT') {
                    return res.status(409).json({
                        erro: 'E-mail já cadastrado.'
                    });
                }

                return res.status(500).json({
                    erro: 'Erro ao cadastrar usuário.'
                });
            }

            res.status(201).json({
                mensagem: 'Usuário cadastrado com sucesso!',
                usuario: { id: this.lastID, nome, email }
            });
        });
    } catch (erro) {
        res.status(500).json({
            erro: 'Erro ao proteger a senha do usuário.'
        });
    }
});

// Validar credenciais de acesso
app.post('/login', (req, res) => {
    const { email, senha } = req.body;

    if (!email || !senha) {
        return res.status(400).json({
            erro: 'E-mail e senha são obrigatórios.'
        });
    }

    db.get(`SELECT * FROM usuarios WHERE email = ?`, [email], async (erro, usuario) => {
        if (erro) {
            return res.status(500).json({
                erro: 'Erro ao realizar login.'
            });
        }

        if (!usuario || !(await bcrypt.compare(senha, usuario.senha))) {
            return res.status(401).json({
                erro: 'E-mail ou senha inválidos.'
            });
        }

        res.json({
            mensagem: 'Login realizado com sucesso!',
            usuario: { id: usuario.id, nome: usuario.nome, email: usuario.email }
        });
    });
});

app.post('/clientes', (req, res) => {
    const { nome, email, telefone } = req.body;

    if (!nome || !email) {
        return res.status(400).json({
            erro: 'Nome e e-mail são obrigatórios.'
        });
    }

    const sql = `
        INSERT INTO clientes (nome, email, telefone)
        VALUES (?, ?, ?)
    `;

    db.run(sql, [nome, email, telefone], function (erro) {
        if (erro) {
            return res.status(500).json({
                erro: 'Erro ao cadastrar cliente.'
            });
        }

        res.status(201).json({
            mensagem: 'Cliente cadastrado com sucesso!',
            cliente: {
                id: this.lastID,
                nome,
                email,
                telefone
            }
        });
    });
});
// Listar todos os clientes
app.get('/clientes', (req, res) => {
    const sql = `SELECT * FROM clientes`;

    db.all(sql, [], (erro, clientes) => {
        if (erro) {
            return res.status(500).json({
                erro: 'Erro ao listar clientes.'
            });
        }

        res.json(clientes);
    });
});
// Cadastrar produto
app.post('/produtos', (req, res) => {
    const { nome, descricao, preco, estoque } = req.body;

    if (!nome || preco === undefined || estoque === undefined) {
        return res.status(400).json({
            erro: 'Nome, preço e estoque são obrigatórios.'
        });
    }

    const sql = `
        INSERT INTO produtos (nome, descricao, preco, estoque)
        VALUES (?, ?, ?, ?)
    `;

    db.run(sql, [nome, descricao, preco, estoque], function (erro) {
        if (erro) {
            return res.status(500).json({
                erro: 'Erro ao cadastrar produto.'
            });
        }

        res.status(201).json({
            mensagem: 'Produto cadastrado com sucesso!',
            produto: {
                id: this.lastID,
                nome,
                descricao,
                preco,
                estoque
            }
        });
    });
});
// Listar todos os produtos
app.get('/produtos', (req, res) => {
    const sql = `SELECT * FROM produtos`;

    db.all(sql, [], (erro, produtos) => {
        if (erro) {
            return res.status(500).json({
                erro: 'Erro ao listar produtos.'
            });
        }

        res.json(produtos);
    });
});
// Cadastrar um novo pedido
app.post('/pedidos', (req, res) => {
    const { cliente_id, produto_id, quantidade, forma_pagamento } = req.body;

    // Buscar o produto para calcular o valor total
    db.get(
        `SELECT * FROM produtos WHERE id = ?`,
        [produto_id],
        (erro, produto) => {
            if (erro) {
                return res.status(500).json({
                    erro: 'Erro ao buscar produto.'
                });
            }

            if (!produto) {
                return res.status(404).json({
                    erro: 'Produto não encontrado.'
                });
            }

            const valor_total = produto.preco * quantidade;

            const sql = `
                INSERT INTO pedidos
                (cliente_id, produto_id, quantidade, valor_total, forma_pagamento)
                VALUES (?, ?, ?, ?, ?)
            `;

            db.run(
                sql,
                [cliente_id, produto_id, quantidade, valor_total, forma_pagamento],
                function (erro) {
                    if (erro) {
                        return res.status(500).json({
                            erro: 'Erro ao cadastrar pedido.'
                        });
                    }

                    res.status(201).json({
                        mensagem: 'Pedido cadastrado com sucesso!',
                        pedido: {
                            id: this.lastID,
                            cliente_id,
                            produto_id,
                            quantidade,
                            valor_total,
                            forma_pagamento,
                            status: 'Pendente'
                        }
                    });
                }
            );
        }
    );
});
// Listar todos os pedidos
app.get('/pedidos', (req, res) => {
    const sql = `
        SELECT
            pedidos.id,
            clientes.nome AS cliente,
            produtos.nome AS produto,
            pedidos.quantidade,
            pedidos.valor_total,
            pedidos.forma_pagamento,
            pedidos.status,
            pedidos.data_pedido
        FROM pedidos
        INNER JOIN clientes ON clientes.id = pedidos.cliente_id
        INNER JOIN produtos ON produtos.id = pedidos.produto_id
        ORDER BY pedidos.id DESC
    `;

    db.all(sql, [], (erro, pedidos) => {
        if (erro) {
            return res.status(500).json({
                erro: 'Erro ao listar pedidos.'
            });
        }

        res.json(pedidos);
    });
});
// Confirmar pagamento de um pedido
app.put('/pedidos/:id/pagamento', (req, res) => {
    const id = req.params.id;

    const sql = `
        UPDATE pedidos
        SET status = 'Confirmado'
        WHERE id = ?
    `;

    db.run(sql, [id], function (erro) {
        if (erro) {
            return res.status(500).json({
                erro: 'Erro ao confirmar pagamento.'
            });
        }

        if (this.changes === 0) {
            return res.status(404).json({
                erro: 'Pedido não encontrado.'
            });
        }

        res.json({
            mensagem: 'Pagamento confirmado com sucesso!',
            pedido_id: id,
            status: 'Confirmado'
        });
    });
});
// Relatório geral de vendas
app.get('/relatorios/vendas', (req, res) => {
    const sql = `
        SELECT
            COUNT(*) AS total_pedidos,
            SUM(CASE WHEN status = 'Confirmado' THEN 1 ELSE 0 END) AS vendas_confirmadas,
            SUM(CASE WHEN status = 'Confirmado' THEN valor_total ELSE 0 END) AS faturamento_total
        FROM pedidos
    `;

    db.get(sql, [], (erro, relatorio) => {
        if (erro) {
            return res.status(500).json({
                erro: 'Erro ao gerar relatório de vendas.'
            });
        }

        res.json(relatorio);
    });
});
// Relatório de vendas por período
app.get('/relatorios/vendas/periodo', (req, res) => {
    const { inicio, fim } = req.query;

    if (!inicio || !fim) {
        return res.status(400).json({
            erro: 'Informe as datas de início e fim.'
        });
    }

    const sql = `
        SELECT
            COUNT(*) AS total_pedidos,
            SUM(CASE WHEN status = 'Confirmado' THEN 1 ELSE 0 END) AS vendas_confirmadas,
            SUM(CASE WHEN status = 'Confirmado' THEN valor_total ELSE 0 END) AS faturamento_total
        FROM pedidos
        WHERE DATE(data_pedido) BETWEEN DATE(?) AND DATE(?)
    `;

    db.get(sql, [inicio, fim], (erro, relatorio) => {
        if (erro) {
            return res.status(500).json({
                erro: 'Erro ao gerar relatório por período.'
            });
        }

        res.json({
            periodo: {
                inicio: inicio,
                fim: fim
            },
            ...relatorio
        });
    });
});

app.listen(PORT, () => {
    console.log(`Servidor rodando em http://localhost:${PORT}`);
});
