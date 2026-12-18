export function promptForObjectDrop(propertyPath) {
    return new Promise((resolve) => {
        const backdrop = document.createElement('div');
        backdrop.className = 'tb-modal-backdrop';

        const box = document.createElement('div');
        box.className = 'tb-modal-box';

        const title = document.createElement('div');
        title.className = 'tb-modal-title';
        title.textContent = 'Lägg till objekt';

        const msg = document.createElement('div');
        msg.className = 'tb-modal-message';
        msg.textContent = `Hur vill du lägga till objektet "${propertyPath}"?`;

        const btnContainer = document.createElement('div');
        btnContainer.className = 'tb-modal-buttons';

        const btnSingle = document.createElement('button');
        btnSingle.textContent = `1. Lägg till som helt objekt ("${propertyPath}")`;
        btnSingle.onclick = () => {
            document.body.removeChild(backdrop);
            resolve('single');
        };

        const btnAll = document.createElement('button');
        btnAll.className = 'btn-secondary';
        btnAll.textContent = `2. Lägg till alla underliggande egenskaper (${propertyPath}.*)`;
        btnAll.onclick = () => {
            document.body.removeChild(backdrop);
            resolve('all');
        };

        const btnCancel = document.createElement('button');
        btnCancel.className = 'btn-cancel';
        btnCancel.textContent = 'Avbryt';
        btnCancel.onclick = () => {
            document.body.removeChild(backdrop);
            resolve('cancel');
        };

        btnContainer.append(btnSingle, btnAll, btnCancel);
        box.append(title, msg, btnContainer);
        backdrop.appendChild(box);
        document.body.appendChild(backdrop);
    });
}

export function promptForArrayConversion(arrayPropPath) {
    return new Promise((resolve) => {
        const backdrop = document.createElement('div');
        backdrop.className = 'tb-modal-backdrop';

        const box = document.createElement('div');
        box.className = 'tb-modal-box';

        const title = document.createElement('div');
        title.className = 'tb-modal-title';
        title.textContent = 'Array-egenskap identifierad';

        const msg = document.createElement('div');
        msg.className = 'tb-modal-message';
        msg.textContent = `Egenskapen "${arrayPropPath}" är av typen Array. Hur vill du konfigurera Array-gruppen?`;

        const btnContainer = document.createElement('div');
        btnContainer.className = 'tb-modal-buttons';

        const btnAll = document.createElement('button');
        btnAll.textContent = `1. Skapa Array-grupp och lägg till alla underliggande egenskaper`;
        btnAll.onclick = () => {
            document.body.removeChild(backdrop);
            resolve('all');
        };

        const btnGallery = document.createElement('button');
        btnGallery.style.backgroundColor = '#a21caf';
        btnGallery.textContent = `2. 🖼️ Skapa som Bildgalleri (Image Gallery)`;
        btnGallery.onclick = () => {
            document.body.removeChild(backdrop);
            resolve('gallery');
        };

        const btnEmpty = document.createElement('button');
        btnEmpty.className = 'btn-secondary';
        btnEmpty.textContent = `3. Skapa Array-grupp men lämna gruppen tom (inga fält)`;
        btnEmpty.onclick = () => {
            document.body.removeChild(backdrop);
            resolve('empty');
        };

        const btnCancel = document.createElement('button');
        btnCancel.className = 'btn-cancel';
        btnCancel.textContent = 'Avbryt';
        btnCancel.onclick = () => {
            document.body.removeChild(backdrop);
            resolve('cancel');
        };

        btnContainer.append(btnAll, btnGallery, btnEmpty, btnCancel);
        box.append(title, msg, btnContainer);
        backdrop.appendChild(box);
        document.body.appendChild(backdrop);
    });
}

export function promptForNewArraySubgroup(arrayPropPath, currentGroupTitle) {
    return new Promise((resolve) => {
        const backdrop = document.createElement('div');
        backdrop.className = 'tb-modal-backdrop';

        const box = document.createElement('div');
        box.className = 'tb-modal-box';

        const title = document.createElement('div');
        title.className = 'tb-modal-title';
        title.textContent = 'Array-egenskap släppt';

        const msg = document.createElement('div');
        msg.className = 'tb-modal-message';
        msg.textContent = `Gruppen "${currentGroupTitle}" innehåller redan data. Hur vill du skapa Array-undergruppen för "${arrayPropPath}"?`;

        const btnContainer = document.createElement('div');
        btnContainer.className = 'tb-modal-buttons';

        const btnAll = document.createElement('button');
        btnAll.textContent = `1. Skapa Array-undergrupp med alla underliggande egenskaper`;
        btnAll.onclick = () => {
            document.body.removeChild(backdrop);
            resolve('all');
        };

        const btnGallery = document.createElement('button');
        btnGallery.style.backgroundColor = '#a21caf';
        btnGallery.textContent = `2. 🖼️ Skapa som Bildgalleri (Image Gallery)`;
        btnGallery.onclick = () => {
            document.body.removeChild(backdrop);
            resolve('gallery');
        };

        const btnEmpty = document.createElement('button');
        btnEmpty.className = 'btn-secondary';
        btnEmpty.textContent = `3. Skapa Array-undergrupp men lämna den tom (inga fält)`;
        btnEmpty.onclick = () => {
            document.body.removeChild(backdrop);
            resolve('empty');
        };

        const btnCancel = document.createElement('button');
        btnCancel.className = 'btn-cancel';
        btnCancel.textContent = 'Avbryt';
        btnCancel.onclick = () => {
            document.body.removeChild(backdrop);
            resolve('cancel');
        };

        btnContainer.append(btnAll, btnGallery, btnEmpty, btnCancel);
        box.append(title, msg, btnContainer);
        backdrop.appendChild(box);
        document.body.appendChild(backdrop);
    });
}
