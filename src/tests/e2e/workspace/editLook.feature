Feature: Editing a character's look on the Cast tab

  @REQ-697-1
  Scenario: I change the look of a character the AI described
    Given I made a comic from the article "https://example.com/article"
    When I edit the first character's look on the Cast tab, with "red hair in a braid" as its hair
    Then the Cast card shows "red hair in a braid" as its hair, and says the look is saved
    And it still shows "red hair in a braid" as its hair after a reload

  @REQ-697-2
  Scenario: The changed look is used for the next panel image
    Given I made a comic from the article "https://example.com/article"
    And I edited the first character's look on the Cast tab, with "red hair in a braid" as its hair
    When I make the second panel's image
    Then the AI gets that character's description with "red hair in a braid" as its hair

  @REQ-697-3
  Scenario: I change the look of a character I wrote
    Given I wrote a comic myself titled "The Lost Map" and added "Mira" who looks "Tall woman in her 40s, red coat, grey bob"
    When I edit Mira's look on the Cast tab to "Tall woman in her 40s, green raincoat, grey bob"
    Then the Cast card shows "Tall woman in her 40s, green raincoat, grey bob"
    And it still shows "Tall woman in her 40s, green raincoat, grey bob" after a reload

  @REQ-697-4
  Scenario: A look part can't be left empty, and Cancel keeps the look
    Given I made a comic from the article "https://example.com/article"
    When I empty the first character's hair in its look and save
    Then "Hair" says "Fill this in" and the look is not changed
    When I cancel the dialog
    Then focus is back on that character's "Edit look" and its hair is as before
