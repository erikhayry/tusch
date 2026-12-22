Feature: Pages and layouts on the canvas

  @REQ-798-1
  Scenario: A new layout applies at once
    Given I made a Pages comic from the article "https://example.com/article"
    When I open page 1's settings and choose "2 side by side" as "Layout of page 1"
    Then page 1 on the canvas shows panel 1 and an empty slot side by side at once, with no Save step
    And page 2 still holds panel 2

  @REQ-798-2
  Scenario: A page's layout is kept after a reload
    Given I made a comic in "Portrait and landscape" format from the article "https://example.com/article"
    And I set page 1's layout to "2 stacked"
    When I reload the comic page
    Then page 1's layout is "2 stacked"

  @REQ-798-3
  Scenario: A layout with fewer slots puts the extra panels out of the comic
    Given I made a Pages comic from the article "https://example.com/article"
    And I set page 1's layout to "2 side by side"
    And I moved panel 2 to "Page 1, slot 2"
    When I set page 1's layout to "1 panel"
    Then page 1 holds panel 1, and the other panel is in "Not in comic"

  @REQ-798-4
  Scenario: Take a panel out of the comic
    Given I made a Pages comic with 3 panels from the article "https://example.com/article"
    When I select panel 2 and press "Take out of the comic"
    Then its page shows an empty slot, the panel is in "Not in comic" under its title with no number, and the panel that was 3 is now panel 2
    And the right panel says "This panel is kept, but readers never see it." and offers "Put back in the comic"

  @REQ-798-5
  Scenario: Put a panel back in the comic
    Given I made a Pages comic with 3 panels from the article "https://example.com/article"
    And I took panel 2 out of the comic
    When I select it in "Not in comic" and press "Put back in the comic"
    Then it fills the empty slot on its own page, it is panel 2 again, and the panel after it is panel 3

  @REQ-798-6
  Scenario: Delete an empty page
    Given I made a Pages comic with 3 panels from the article "https://example.com/article"
    And I took panel 3 out of the comic
    When I select page 3 and delete it and confirm
    Then the comic has 2 pages, with focus on "Add page"

  @REQ-798-7
  Scenario: A page that holds panels can't be deleted
    Given I made a Pages comic from the article "https://example.com/article"
    When I select page 1
    Then "Delete page" is disabled
