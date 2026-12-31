require('dotenv').config();

const express = require('express');
const cors = require('cors');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const db = require('./database');
const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors({
    origin: [
        'http://127.0.0.1:8080',
        'http://localhost:8080',
        process.env.FRONTEND_URL
    ].filter(Boolean)
}));
app.use(express.json());
// Middleware de autenticação
function autenticarToken(req, res, next) {
    const authorization = req.headers.authorization;
    const partes = authorization?.split(' ');

    if (!partes || partes.length !== 2 ||
        partes[0] !== 'Bearer' || !partes[1]) {
        return res.status(401).json({
            mensagem: 'Token de acesso não informado ou inválido.'
        });
    }

    const token = partes[1];

    try {
        const usuario = jwt.verify(
            token,
            process.env.JWT_SECRET,
            { algorithms: ['HS256'] }
        );

        req.usuario = usuario;
        next();

    } catch (erro) {
        return res.status(401).json({
            mensagem: 'Token inválido ou expirado.'
        });
    }
}
// Cadastro de usuários
app.post('/usuarios', autenticarToken, async (req, res) => {
    const { nome, email, senha } = req.body;

    if (!nome || !email || !senha) {
        return res.status(400).json({
            mensagem: 'Preencha todos os campos obrigatórios.'
        });
    }

    if (typeof senha !== 'string' || senha.length < 8 ||
        Buffer.byteLength(senha, 'utf8') > 72) {
        return res.status(400).json({
            mensagem: 'A senha deve ter pelo menos 8 caracteres e no máximo 72 bytes.'
        });
    }

    try {
        const senhaHash = await bcrypt.hash(senha, 10);

        const sql = `
            INSERT INTO usuarios (nome, email, senha)
            VALUES (?, ?, ?)
        `;

        db.run(sql, [nome, email, senhaHash], function (erro) {
            if (erro) {
                if (erro.code === 'SQLITE_CONSTRAINT' &&
                    erro.message.includes('usuarios.email')) {
                    return res.status(409).json({
                        mensagem: 'Este e-mail já está cadastrado.'
                    });
                }

                return res.status(500).json({
                    mensagem: 'Erro ao cadastrar usuário.'
                });
            }

            res.status(201).json({
                mensagem: 'Usuário cadastrado com sucesso!',
                id: this.lastID
            });
        });

    } catch (erro) {
        res.status(500).json({
            mensagem: 'Erro ao processar o cadastro.'
        });
    }
});
// Login de usuários
app.post('/login', (req, res) => {
    const { email, senha } = req.body || {};

    if (typeof email !== 'string' || !email.trim() ||
        typeof senha !== 'string' || !senha ||
        Buffer.byteLength(senha, 'utf8') > 72) {
        return res.status(400).json({
            mensagem: 'Informe um e-mail e uma senha válidos.'
        });
    }

    const sql = 'SELECT * FROM usuarios WHERE email = ?';

    db.get(sql, [email], async (erro, usuario) => {
        if (erro) {
            return res.status(500).json({
                mensagem: 'Erro ao realizar login.'
            });
        }

        if (!usuario) {
            return res.status(401).json({
                mensagem: 'E-mail ou senha incorretos.'
            });
        }

        try {
            const senhaValida = await bcrypt.compare(
                senha, usuario.senha
            );

            if (!senhaValida) {
                return res.status(401).json({
                    mensagem: 'E-mail ou senha incorretos.'
                });
            }

            const token = jwt.sign(
                { id: usuario.id },
                process.env.JWT_SECRET,
                { algorithm: 'HS256', expiresIn: '2h' }
            );

            res.status(200).json({
                mensagem: 'Login realizado com sucesso!',
                token: token,
                usuario: {
                    id: usuario.id,
                    nome: usuario.nome,
                    email: usuario.email
                }
            });

        } catch (erro) {
            res.status(500).json({
                mensagem: 'Erro ao verificar a senha.'
            });
        }
    });
});
app.get('/', (req, res) => {
    res.json({
        mensagem: 'API do Sistema de Gestão de Vendas Online funcionando!'
    });
});
app.post('/clientes', autenticarToken, (req, res) => {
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
app.get('/clientes', autenticarToken, (req, res) => {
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
app.post('/produtos', autenticarToken, (req, res) => {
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
app.get('/produtos', autenticarToken, (req, res) => {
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
app.post('/pedidos', autenticarToken, (req, res) => {
    const { cliente_id, produto_id, quantidade, forma_pagamento } = req.body;
    if (!Number.isInteger(Number(quantidade)) || Number(quantidade) <= 0) {
        return res.status(400).json({
            erro: 'A quantidade deve ser um número inteiro maior que zero.'
        });
    }
    // Buscar o produto para calcular o valor total
    db.get(
        `SELECT * FROM produtos WHERE id = ?`,
        [produto_id],
        (erro, produto) => {
            if (erro) {
    if (erro.message.includes('Estoque insuficiente')) {
        return res.status(400).json({
            erro: 'Estoque insuficiente para realizar o pedido.'
        });
    }

    if (erro.message.includes('Quantidade invalida')) {
        return res.status(400).json({
            erro: 'Quantidade inválida.'
        });
    }

    return res.status(500).json({
        erro: 'Erro ao cadastrar pedido.'
    });
}

            if (!produto) {
                return res.status(404).json({
                    erro: 'Produto não encontrado.'
                });
            }
            if (Number(quantidade) > produto.estoque) {
                return res.status(400).json({
                    erro: `Estoque insuficiente. Existem apenas ${produto.estoque} unidades disponíveis.`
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
app.get('/pedidos', autenticarToken, (req, res) => {
    const { inicio, fim } = req.query;
    const parametros = [];

    let sql = `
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
        `;

    if (inicio && fim) {
        sql += ` WHERE DATE(pedidos.data_pedido) BETWEEN DATE(?) AND DATE(?)`;
        parametros.push(inicio, fim);
    }

    sql += ` ORDER BY pedidos.id DESC`;

    db.all(sql, parametros, (erro, pedidos) => {
        if (erro) {
            return res.status(500).json({
                erro: 'Erro ao listar pedidos.'
            });
        }

        res.json(pedidos);
    });
});
// Confirmar pagamento de um pedido
app.put('/pedidos/:id/pagamento', autenticarToken, (req, res) => {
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
app.get('/relatorios/vendas', autenticarToken, (req, res) => {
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
app.get('/relatorios/vendas/periodo', autenticarToken, (req, res) => {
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

db.get(
    "SELECT name FROM sqlite_master WHERE type = 'trigger' AND name = ?",
    ['controlar_estoque_pedido'],
    (erro, trigger) => {
        if (erro || !trigger) {
            console.error('Falha na configuração do controle de estoque.');
            process.exit(1);
        }

        app.listen(PORT, () => {
            console.log(`Servidor rodando em http://localhost:${PORT}`);
        });
    }
);
