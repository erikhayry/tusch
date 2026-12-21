Feature: The Cast tab

  @REQ-807-1
  Scenario: The Cast tab lists each character with a face and a count
    Given I made a comic from the article "https://example.com/article"
    And its first two panels have an image
    When I open the Cast tab at 1280 px
    Then each character is a row with a small picture of its face, its name and "In 2 panels" or its own count
    And a screen reader skips the picture

  @REQ-807-2
  Scenario: Choosing a character shows it in the right panel
    Given I made a comic from the article "https://example.com/article"
    And its first two panels have an image
    When I choose the first character in the Cast tab
    Then the right panel shows its name, its look and one same-size thumbnail for each panel it appears in, with that panel's number
    And the address names the character, also after a reload

  @REQ-807-3
  Scenario: A new episode starts from the character's cast
    Given I made a comic from the article "https://example.com/article"
    When I choose the first character in the Cast tab and press "New episode with this cast"
    Then the "New comic" dialog opens over the comic on "New episode", with "Characters from" and the comic's title

  @REQ-297-3
  Scenario: A character shows how many panels it appears in
    Given I made a comic from the article "https://example.com/article"
    Then in the Cast tab at 1280 px each character's row says "In 0 panels", as many as its thumbnails
    Given I generated an image for panel 1
    Then in the Cast tab at 1280 px each character's row says "In 1 panel", as many as its thumbnails
    Given I generated an image for panel 2
    Then in the Cast tab at 1280 px each character's row says "In 2 panels", as many as its thumbnails

  @REQ-014
  Scenario: Characters show the panels they appear in, and preview a crop not stored yet
    Given my browser stores an example comic from an earlier visit whose crops were never made
    When I open the comic page at 1280 px
    Then each character has a thumbnail for each panel it appears in, and previewing it shows the crop from the panel image

  @REQ-472-3
  Scenario: A panel without a stored crop shows a preview
    Given my browser stores an example comic from an earlier visit whose crops were never made
    When I open the comic page at 1280 px
    Then each character's crop for such a panel has a dashed border and the label "Preview"

  @REQ-047
  Scenario: Deleting a panel removes its character images
    Given I made a comic from the article "https://example.com/article"
    And its first two panels have an image
    When I delete panel 1 on the comic's page
    Then the characters stay, without their images from panel 1 or those images' files
    And the panel image's file is gone
    And their images and files from panel 2 are kept
    And after a reload the images from panel 1 are still gone
