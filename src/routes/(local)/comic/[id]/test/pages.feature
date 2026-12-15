Feature: Pages

  @REQ-496-1
  Scenario: A new comic has one panel per page
    Given I made a comic from the article "https://example.com/article"
    Then every page's layout is "1 panel"
    And every page holds one panel

  @REQ-496-2
  Scenario: Choosing a layout keeps each page's panels
    Given I made a comic from the article "https://example.com/article"
    When I set page 1's layout to "2 side by side" and save the pages
    Then page 1 holds panel 1 and an empty slot
    And page 2 holds panel 2

  @REQ-593-1
  Scenario: A layout with fewer slots puts the extra panels on the side
    Given I made a comic from the article "https://example.com/article"
    And I set page 1's layout to "2 side by side" and saved the pages
    And I moved panel 2 to "Page 1, slot 2"
    When I set page 1's layout to "1 panel" and save the pages
    Then page 1 holds panel 1, with panel 2 on the side

  @REQ-496-3
  Scenario: A page's layout is kept after a reload
    Given I made a comic from the article "https://example.com/article"
    And I set page 1's layout to "2 stacked" and saved the pages
    When I reload the comic page
    Then page 1's layout is "2 stacked"

  @REQ-593-2
  Scenario: Move a panel into an empty slot
    Given I made a comic from the article "https://example.com/article"
    And I set page 1's layout to "2 side by side" and saved the pages
    When I move panel 3 to "Page 1, slot 2"
    Then page 1 holds the panels that were 1 and 3
    And page 3 has no panels

  @REQ-593-3
  Scenario: Moving a panel into a full slot swaps the two
    Given I made a comic from the article "https://example.com/article"
    When I move panel 1 to "Page 3, slot 1"
    Then page 1 holds the panel that was 3 and page 3 the panel that was 1

  @REQ-593-4
  Scenario: Moved panels stay where I put them after a reload
    Given I made a comic from the article "https://example.com/article"
    And I moved panel 1 to "Page 3, slot 1"
    When I reload the comic page
    Then page 1 holds the panel that was 3 and page 3 the panel that was 1

  @REQ-593-5
  Scenario: Move a panel to a page's side
    Given I made a comic from the article "https://example.com/article"
    When I move panel 3 to "Page 1, on the side"
    Then page 1 holds panel 1, with the panel that was 3 on the side
    And that panel's card under "Panels" says "Not on a page"
    And page 3 has no panels

  @REQ-593-6
  Scenario: Move a panel from the side into an empty slot
    Given I made a comic from the article "https://example.com/article"
    And I moved panel 3 to "Page 1, on the side"
    When I move the panel on page 1's side to "Page 3, slot 1"
    Then page 3 holds it again and page 1 has nothing on the side

  # A comic of 3 panels: the ticket's page numbers (page 4, "2 pages") are those of three pages.
  @REQ-593-7
  Scenario: Add an empty page
    Given I made a comic with 3 panels from the article "https://example.com/article"
    When I press "Add page"
    Then page 4's layout is "1 panel" and it has no panels
    And I can move a panel to "Page 4, slot 1"

  @REQ-593-8
  Scenario: Delete an empty page
    Given I made a comic with 3 panels from the article "https://example.com/article"
    And I moved panel 3 to "Page 1, on the side"
    When I delete page 3 and confirm
    Then the comic has 2 pages
    And pages 1 and 2, which hold panels, have no "Delete page" button

  @REQ-496-4
  Scenario: Deleting a panel leaves its slot empty
    Given I made a comic from the article "https://example.com/article"
    And I set page 1's layout to "2 side by side" and saved the pages
    And I moved panel 3 to "Page 1, slot 2"
    When I delete panel 1
    Then page 1's first slot is empty and its second still holds the panel that was 3

  @REQ-593-9
  Scenario: A new panel goes into the next empty slot of its page
    Given I made a comic from the article "https://example.com/article"
    And I set page 1's layout to "2 side by side" and saved the pages
    When I add a panel after panel 1 and leave the instruction empty
    And I go back to the comic page
    Then page 1 holds panel 1 and the new panel

  @REQ-593-10
  Scenario: A new panel after a full page gets a page of its own
    Given I made a comic from the article "https://example.com/article"
    When I add a panel after panel 1 and leave the instruction empty
    And I go back to the comic page
    Then page 2 holds only the new panel and its layout is "1 panel"
    And page 3 holds the panel that was 2

  @REQ-593-11
  Scenario: A comic saved before pages held their own panels keeps its pages
    Given I have a comic saved before pages held their own panels, with page 1's layout "2 stacked"
    When I open its comic page
    Then page 1 holds panels 1 and 2 and page 2 holds panel 3
