Feature: Importing a comic

  @REQ-493-1
  Scenario: Import a comic file into my library
    Given I made a comic from the article "https://example.com/article" and exported its data
    And I open my library in another browser
    When I import that file from my library
    Then its comic page opens with the same title, cover, panels and characters, images included
    And my library lists it, also after I reload

  @REQ-493-2
  Scenario: Importing a comic I already have adds a separate copy
    Given I made a comic from the article "https://example.com/article" and exported its data
    When I import that file from my library
    And I go back to my library
    Then my library shows "Your comics" with 2 next to it
    When I delete the copy from my library
    Then the original still opens with its cover and panel images

  @REQ-493-3
  Scenario: A file that isn't a Tusch comic file is refused
    Given I made a comic from the article "https://example.com/article"
    When I import a file that isn't a Tusch comic file from my library
    Then I see the error "This isn't a Tusch comic file."
    And my library still shows "Your comics" with 1 next to it

  @REQ-493-4
  Scenario: A damaged comic file is refused
    Given I have a Tusch comic file whose comic data is damaged
    When I import that file from my library
    Then I see the error "This comic file is damaged and can't be imported."
    And my library is empty

  @REQ-493-5
  Scenario: A comic file from a newer version is refused
    Given I have a Tusch comic file from a newer version of Tusch
    When I import that file from my library
    Then I see the error "This comic file was made by a newer version of Tusch. Reload the page and try again."
    And my library is empty

  @REQ-493-6
  Scenario: Importing without enough storage space saves nothing
    Given I made a comic from the article "https://example.com/article" and exported its data
    And this browser has no storage space left
    When I import that file from my library
    Then I see the error "There isn't enough storage space in this browser to import this comic. Delete a comic and try again."
    And my library still shows "Your comics" with 1 next to it, and no image of the file is saved

  @REQ-654-1
  Scenario: A comic file the first version of Tusch exported imports
    Given I have a comic file the first version of Tusch exported
    When I import that file from my library
    Then its comic page opens with the title "Everything v1 saved" and its cover
    And my library lists it, also after I reload

  @REQ-495-3
  Scenario: An imported comic's setting shows every season and time of day in Swedish
    Given I have a Tusch comic file whose setting has every season and every time of day
    And I chose Swedish
    When I import that file from my library
    Then its Cover and settings list the seasons "Vår", "Sommar", "Höst" and "Vinter" under "Årstider"
    And the times "Gryning", "Morgon", "Mitt på dagen", "Eftermiddag", "Skymning" and "Natt" under "Tid på dygnet"

  @REQ-902-7
  Scenario: An imported comic gets small copies of its images
    Given I made a comic from the article "https://example.com/article" and exported its data
    And I open my library in another browser
    When I import that file from my library
    Then the cover, the panel images and each character's pictures each have a small copy kept beside them
