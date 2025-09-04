const express = require('express');
const axios = require('axios');
const app = express();
const port = process.env.PORT || 3000;

app.use(express.json());

// Store logs
const logs = [];
function addLog(message) {
    const timestamp = new Date().toISOString();
    logs.push({ timestamp, message });
    console.log(`${timestamp}: ${message}`);
    // Keep only last 100 logs
    if (logs.length > 100) logs.shift();
}

// Airtable API configuration
const AIRTABLE_TOKEN = process.env.AIRTABLE_TOKEN || process.env.AIRTABLE_API_KEY;
const AIRTABLE_BASE_URL = 'https://api.airtable.com/v0';

// Headers for Airtable API
const getHeaders = () => ({
    'Authorization': `Bearer ${AIRTABLE_TOKEN}`,
    'Content-Type': 'application/json'
});

// GET / - Status and available endpoints
app.get('/', (req, res) => {
    res.json({
        status: 'active',
        service: 'Airtable Table Creator',
        description: 'Create new tables in your Airtable bases',
        endpoints: {
            'GET /': 'This status page',
            'GET /health': 'Health check',
            'GET /logs': 'View recent logs',
            'GET /bases': 'List all bases',
            'POST /create-table': 'Create a new table',
            'POST /test': 'Test the service'
        },
        usage: {
            createTable: {
                method: 'POST',
                endpoint: '/create-table',
                body: {
                    baseId: 'Your base ID',
                    tableName: 'Name for the new table',
                    fields: [
                        { name: 'Field Name', type: 'singleLineText' },
                        { name: 'Another Field', type: 'number' }
                    ]
                }
            }
        }
    });
});

// GET /health - Health check
app.get('/health', (req, res) => {
    const hasToken = !!AIRTABLE_TOKEN;
    res.json({
        status: hasToken ? 'healthy' : 'unhealthy',
        hasCredentials: hasToken,
        timestamp: new Date().toISOString(),
        service: 'Airtable Table Creator'
    });
});

// GET /logs - View recent logs
app.get('/logs', (req, res) => {
    res.json({
        logs: logs.slice(-50), // Last 50 logs
        count: logs.length
    });
});

// GET /bases - List all bases
app.get('/bases', async (req, res) => {
    try {
        addLog('Fetching Airtable bases...');
        
        if (!AIRTABLE_TOKEN) {
            return res.status(401).json({ error: 'Airtable token not configured' });
        }

        const response = await axios.get('https://api.airtable.com/v0/meta/bases', {
            headers: getHeaders()
        });

        addLog(`Found ${response.data.bases.length} bases`);
        res.json({
            success: true,
            bases: response.data.bases.map(base => ({
                id: base.id,
                name: base.name,
                permissionLevel: base.permissionLevel
            }))
        });

    } catch (error) {
        addLog(`Error fetching bases: ${error.message}`);
        res.status(500).json({ 
            error: 'Failed to fetch bases',
            details: error.response?.data || error.message 
        });
    }
});

// POST /create-table - Create a new table
app.post('/create-table', async (req, res) => {
    try {
        const { baseId, tableName, fields } = req.body;

        if (!baseId || !tableName) {
            return res.status(400).json({ 
                error: 'baseId and tableName are required',
                usage: {
                    baseId: 'Your Airtable base ID (e.g., appXXXXXXXXXX)',
                    tableName: 'Name for your new table',
                    fields: 'Optional array of field definitions'
                }
            });
        }

        if (!AIRTABLE_TOKEN) {
            return res.status(401).json({ error: 'Airtable token not configured' });
        }

        addLog(`Creating table "${tableName}" in base ${baseId}...`);

        // Default fields if none provided
        const defaultFields = fields || [
            { name: 'Name', type: 'singleLineText' },
            { name: 'Created', type: 'createdTime' }
        ];

        const tableData = {
            name: tableName,
            fields: defaultFields
        };

        const response = await axios.post(
            `${AIRTABLE_BASE_URL}/meta/bases/${baseId}/tables`,
            tableData,
            { headers: getHeaders() }
        );

        addLog(`Successfully created table "${tableName}" with ID: ${response.data.id}`);

        res.json({
            success: true,
            message: `Table "${tableName}" created successfully`,
            table: {
                id: response.data.id,
                name: response.data.name,
                fields: response.data.fields
            }
        });

    } catch (error) {
        addLog(`Error creating table: ${error.message}`);
        res.status(500).json({ 
            error: 'Failed to create table',
            details: error.response?.data || error.message 
        });
    }
});

// POST /test - Test the service
app.post('/test', async (req, res) => {
    try {
        addLog('Running test...');

        if (!AIRTABLE_TOKEN) {
            return res.json({
                success: false,
                error: 'Airtable token not configured',
                suggestion: 'Please configure AIRTABLE_TOKEN environment variable'
            });
        }

        // Test by fetching bases
        const response = await axios.get('https://api.airtable.com/v0/meta/bases', {
            headers: getHeaders()
        });

        addLog(`Test successful - found ${response.data.bases.length} bases`);

        res.json({
            success: true,
            message: 'Service is working correctly',
            basesFound: response.data.bases.length,
            availableBases: response.data.bases.map(base => ({
                id: base.id,
                name: base.name
            }))
        });

    } catch (error) {
        addLog(`Test failed: ${error.message}`);
        res.json({
            success: false,
            error: 'Service test failed',
            details: error.response?.data || error.message
        });
    }
});

app.listen(port, () => {
    addLog(`Airtable Table Creator service started on port ${port}`);
});