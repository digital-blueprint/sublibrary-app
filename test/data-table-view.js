import {assert} from 'chai';

import '../src/data-table-view/dbp-data-table-view.js';

suite('dbp-data-table-view basics', () => {
    let node;

    suiteSetup(async () => {
        node = document.createElement('dbp-data-table-view');
        document.body.appendChild(node);
        await node.updateComplete;
    });

    suiteTeardown(() => {
        node.remove();
    });

    test('should render', () => {
        assert(node.shadowRoot !== undefined);
    });

    test('CSV and Excel use the date sort order without exporting its timestamp', async () => {
        node.exportable = true;
        node.set_columns([{title: 'Book'}, {title: 'Due date'}, null, {title: 'Library'}])
            .set_columnDefs([
                {targets: [1], orderData: [2]},
                {targets: [2], visible: false},
            ])
            .set_defaultOrder([[1, 'asc']])
            .set_datatable([
                ['Atlas', '02.01.2026', 1767312000, 'North'],
                ['Botany', '18.12.2025', 1766016000, 'West'],
            ]);
        await node.updateComplete;

        const table = node.getTable();
        for (const format of ['csvHtml5', 'excelHtml5']) {
            const button = table.init().buttons.find((item) => item.extend === format);
            const data = table.buttons.exportData(button.exportOptions);
            assert.deepEqual(data.header, ['Book', 'Due date', 'Library'], format);
            assert.deepEqual(
                data.body,
                [
                    ['Botany', '18.12.2025', 'West'],
                    ['Atlas', '02.01.2026', 'North'],
                ],
                format,
            );
        }
    });
});
